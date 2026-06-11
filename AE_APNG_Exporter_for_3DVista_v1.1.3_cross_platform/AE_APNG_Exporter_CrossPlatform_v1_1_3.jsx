/*
AE APNG Exporter for 3DVista
Cross-platform Version: 1.1.3

Base:
  Clean v1.0 / working v10 logic

Purpose:
  Active/selected AE composition
  -> PNG sequence
  -> APNG via apngasm

Windows:
  Uses apngasm.exe

macOS:
  Uses apngasm
  Recommended install:
    brew install apngasm

Key policy:
  - Prefer internal 8bpc PNG Sequence template source:
      _HIDDEN X-Factor 8
      _HIDDEN X-Factor 8 Premul
  - Create/use:
      APNG_PNG_ALPHA_8BPC_V2
  - Validate before rendering:
      Format   : PNG Sequence
      Channels : RGB + Alpha
      Depth    : Millions of Colors+
  - FPS follows composition by default.
  - Pass explicit PNG file list to apngasm; no wildcard.

Required AE setting:
  Edit > Preferences > Scripting & Expressions
  Allow Scripts to Write Files and Access Network
*/

#target aftereffects

(function AE_APNG_Exporter(thisObj) {
    var SCRIPT_NAME = "AE APNG Exporter";
    var VERSION = "1.1.3";

    var REQUIRED_TEMPLATE = "APNG_PNG_ALPHA_8BPC_V2";
    var DEFAULT_FPS = 15;

    function isMacOS() {
        return String($.os).toLowerCase().indexOf("mac") >= 0;
    }

    function isWindows() {
        return String($.os).toLowerCase().indexOf("windows") >= 0;
    }

    function getScriptFolder() {
        try {
            return new File($.fileName).parent;
        } catch (e) {
            return null;
        }
    }

    function firstExistingFile(paths) {
        for (var i = 0; i < paths.length; i++) {
            try {
                var f = new File(paths[i]);
                if (f.exists) return f.fsName;
            } catch (e) {}
        }
        return "";
    }

    function detectApngasmPath() {
        var scriptFolder = getScriptFolder();
        var paths = [];

        if (scriptFolder) {
            if (isWindows()) {
                paths.push(scriptFolder.fsName + "/apngasm.exe");
            } else {
                paths.push(scriptFolder.fsName + "/apngasm");
            }
        }

        if (isMacOS()) {
            // Apple Silicon Homebrew
            paths.push("/opt/homebrew/bin/apngasm");

            // Intel Homebrew
            paths.push("/usr/local/bin/apngasm");

            // Other possible manual install locations
            paths.push("/usr/bin/apngasm");
            paths.push("/usr/local/apngasm/apngasm");
        }

        if (isWindows()) {
            // Same-folder copy is preferred.
            // These are only simple fallback examples; users can browse manually.
            paths.push("C:/apngasm/apngasm.exe");
            paths.push("C:/Program Files/apngasm/apngasm.exe");
        }

        var detected = firstExistingFile(paths);
        if (detected !== "") return detected;

        if (isMacOS()) return "/opt/homebrew/bin/apngasm";
        if (isWindows()) return "apngasm.exe";

        return "apngasm";
    }

    function getSettingsFile() {
        return new File(Folder.userData.fsName + "/AE_APNG_Exporter_cross_platform_settings.txt");
    }

    function readSettings() {
        var s = {
            apngasm: detectApngasmPath(),
            fps: DEFAULT_FPS,
            useCompFps: true,
            keepFrames: true,
            autoCreateTemplate: true
        };

        var f = getSettingsFile();
        if (!f.exists) return s;

        try {
            f.open("r");
            while (!f.eof) {
                var line = f.readln();
                var idx = line.indexOf("=");
                if (idx <= 0) continue;

                var key = line.substring(0, idx);
                var val = line.substring(idx + 1);

                if (key === "apngasm") s.apngasm = val;
                if (key === "fps") s.fps = parseFloat(val) || DEFAULT_FPS;
                if (key === "useCompFps") s.useCompFps = (val === "true");
                if (key === "keepFrames") s.keepFrames = (val === "true");
                if (key === "autoCreateTemplate") s.autoCreateTemplate = (val === "true");
            }
            f.close();
        } catch (e) {}

        return s;
    }

    function writeSettings(s) {
        try {
            var f = getSettingsFile();
            f.open("w");
            f.writeln("apngasm=" + s.apngasm);
            f.writeln("fps=" + s.fps);
            f.writeln("useCompFps=" + (s.useCompFps ? "true" : "false"));
            f.writeln("keepFrames=" + (s.keepFrames ? "true" : "false"));
            f.writeln("autoCreateTemplate=" + (s.autoCreateTemplate ? "true" : "false"));
            f.close();
        } catch (e) {
            alert("Failed to save settings.\n\n" + e.toString());
        }
    }

    function sanitizeFileName(name) {
        /*
        Keep command-line paths conservative.
        macOS/Homebrew apngasm can reject paths with spaces or non-ASCII names.
        */
        var s = String(name);
        s = s.replace(/^\s+|\s+$/g, "");
        s = s.replace(/\s+/g, "_");
        s = s.replace(/[\\\/:\*\?"<>\|]/g, "_");
        s = s.replace(/[^A-Za-z0-9_\-\.]/g, "_");
        s = s.replace(/_+/g, "_");
        if (s === "" || s === "_" || s === ".") s = "comp";
        return s;
    }

    function ensureFolder(path) {
        var f = new Folder(path);
        if (!f.exists) {
            if (!f.create()) {
                throw new Error("Could not create folder: " + path);
            }
        }
        return f;
    }

    function getActiveComp() {
        var item = app.project.activeItem;
        if (item && item instanceof CompItem) return item;

        if (app.project.selection && app.project.selection.length > 0) {
            var sel = app.project.selection[0];
            if (sel instanceof CompItem) return sel;
        }

        return null;
    }

    function gcd(a, b) {
        a = Math.abs(Math.round(a));
        b = Math.abs(Math.round(b));
        while (b !== 0) {
            var t = b;
            b = a % b;
            a = t;
        }
        return a || 1;
    }

    function frameRateToDelayParts(rate) {
        rate = parseFloat(rate);
        if (!rate || rate <= 0) rate = DEFAULT_FPS;

        if (Math.abs(rate - 23.976) < 0.02) return { num: 1001, den: 24000, label: "23.976" };
        if (Math.abs(rate - 29.97) < 0.02) return { num: 1001, den: 30000, label: "29.97" };
        if (Math.abs(rate - 59.94) < 0.03) return { num: 1001, den: 60000, label: "59.94" };
        if (Math.abs(rate - 119.88) < 0.06) return { num: 1001, den: 120000, label: "119.88" };

        var rounded = Math.round(rate);
        if (Math.abs(rate - rounded) < 0.0001) {
            return { num: 1, den: rounded, label: String(rounded) };
        }

        var num = 1000;
        var den = Math.round(rate * 1000);
        var g = gcd(num, den);

        return { num: num / g, den: den / g, label: String(rate) };
    }

    function findSettingValueRecursive(obj, keyName) {
        if (obj === null || obj === undefined) return null;
        var target = String(keyName).toLowerCase();

        function walk(x, depth) {
            if (depth > 8 || x === null || x === undefined) return null;
            if (typeof x !== "object") return null;

            for (var k in x) {
                try {
                    if (String(k).toLowerCase() === target) return x[k];

                    var v = x[k];
                    if (typeof v === "object") {
                        var found = walk(v, depth + 1);
                        if (found !== null && found !== undefined) return found;
                    }
                } catch (e) {}
            }

            return null;
        }

        return walk(obj, 0);
    }

    function getOutputModuleSummary(outputModule) {
        var s = { format: "", channels: "", depth: "", color: "" };

        try {
            var settings = outputModule.getSettings(GetSettingsFormat.STRING);
            s.format = String(findSettingValueRecursive(settings, "Format") || "");
            s.channels = String(findSettingValueRecursive(settings, "Channels") || "");
            s.depth = String(findSettingValueRecursive(settings, "Depth") || "");
            s.color = String(findSettingValueRecursive(settings, "Color") || "");
        } catch (e) {}

        return s;
    }

    function logOutputModuleSummary(outputModule, log, title) {
        var s = getOutputModuleSummary(outputModule);
        log(title);
        log("  Format   : " + s.format);
        log("  Channels : " + s.channels);
        log("  Depth    : " + s.depth);
        log("  Color    : " + s.color);
        return s;
    }

    function isGoodPngMillionsAlpha(outputModule) {
        var s = getOutputModuleSummary(outputModule);
        var f = s.format.toLowerCase();
        var c = s.channels.toLowerCase();
        var d = s.depth.toLowerCase();

        if (f.indexOf("png") < 0) return false;
        if (f.indexOf("sequence") < 0 && f.indexOf("シーケンス") < 0) return false;
        if (c.indexOf("alpha") < 0 && c.indexOf("アルファ") < 0) return false;
        if (d.indexOf("trillions") >= 0) return false;
        if (d.indexOf("兆") >= 0) return false;
        if (d.indexOf("millions") < 0 && d.indexOf("百万") < 0) return false;

        return true;
    }

    function templateExists(outputModule, templateName) {
        try {
            outputModule.applyTemplate(templateName);
            return true;
        } catch (e) {
            return false;
        }
    }

    function templateNameExists(outputModule, name) {
        try {
            var templates = outputModule.templates;
            for (var i = 0; i < templates.length; i++) {
                if (String(templates[i]) === String(name)) return true;
            }
        } catch (e) {}
        return false;
    }

    function addCandidateIfExists(outputModule, candidates, name) {
        if (templateNameExists(outputModule, name)) {
            candidates.push(name);
        }
    }

    function tryApplyBasicOutputSettings(outputModule, log) {
        /*
        Best effort only.
        Some AE environments expose Channels/Depth/Color as read-only.
        The real fix is choosing _HIDDEN X-Factor 8 as the source template.
        */
        try {
            outputModule.setSettings({
                "Video Output": {
                    "Channels": "RGB + Alpha",
                    "Depth": "Millions of Colors+",
                    "Color": "Straight (Unmatted)"
                }
            });
            log("Applied basic Output Module settings where supported.");
        } catch (e) {
            log("Basic Output Module setting correction skipped: " + e.toString());
        }
    }

    function createRequiredTemplate(outputModule, log) {
        log("Creating template: " + REQUIRED_TEMPLATE);

        var oldBpc = null;

        try {
            oldBpc = app.project.bitsPerChannel;
            app.project.bitsPerChannel = 8;
            log("Temporarily set project bitsPerChannel to 8.");

            var candidates = [];

            /*
            _HIDDEN X-Factor 16 may produce Trillions of Colors+.
            _HIDDEN X-Factor 8 is the preferred source for Millions of Colors+.
            */
            addCandidateIfExists(outputModule, candidates, "_HIDDEN X-Factor 8");
            addCandidateIfExists(outputModule, candidates, "_HIDDEN X-Factor 8 Premul");
            addCandidateIfExists(outputModule, candidates, "PNG Sequence");
            addCandidateIfExists(outputModule, candidates, "PNG Sequence with Alpha");

            if (candidates.length <= 0) {
                throw new Error(
                    "No source Output Module Template for PNG Sequence was found.\n\n" +
                    "After Effects needs _HIDDEN X-Factor 8 or another PNG Sequence template."
                );
            }

            for (var i = 0; i < candidates.length; i++) {
                var source = candidates[i];

                log("Testing source template: " + source);
                outputModule.applyTemplate(source);
                tryApplyBasicOutputSettings(outputModule, log);

                logOutputModuleSummary(outputModule, log, "Candidate summary:");

                if (!isGoodPngMillionsAlpha(outputModule)) {
                    log("Rejected source template: " + source);
                    continue;
                }

                outputModule.saveAsTemplate(REQUIRED_TEMPLATE);
                log("Created template:");
                log("  Source: " + source);
                log("  New   : " + REQUIRED_TEMPLATE);
                return true;
            }

            throw new Error(
                "Could not automatically create a PNG Sequence / RGB+Alpha / Millions+ template.\n\n" +
                "Create it manually in After Effects.\n\n" +
                "Format: PNG Sequence\n" +
                "Channels: RGB + Alpha\n" +
                "Depth: Millions of Colors+\n" +
                "Color: Straight / Unmatted"
            );

        } finally {
            if (oldBpc !== null) {
                try {
                    app.project.bitsPerChannel = oldBpc;
                    log("Restored project bitsPerChannel: " + oldBpc);
                } catch (e) {}
            }
        }
    }

    function applyOrCreateTemplate(outputModule, autoCreate, log) {
        if (templateExists(outputModule, REQUIRED_TEMPLATE)) {
            log("Template exists: " + REQUIRED_TEMPLATE);
            logOutputModuleSummary(outputModule, log, "Existing template summary:");

            if (isGoodPngMillionsAlpha(outputModule)) return;

            log("Existing template is invalid. A clean template must be recreated.");
        }

        if (!autoCreate) {
            throw new Error(
                "The required Output Module Template does not exist or is invalid.\n\n" +
                "Required name: " + REQUIRED_TEMPLATE + "\n\n" +
                "Enable automatic template creation, or create it manually in After Effects."
            );
        }

        createRequiredTemplate(outputModule, log);

        outputModule.applyTemplate(REQUIRED_TEMPLATE);
        logOutputModuleSummary(outputModule, log, "Required template summary:");

        if (!isGoodPngMillionsAlpha(outputModule)) {
            throw new Error("The created template failed validation.");
        }
    }

    function getPngFiles(folder) {
        var f = new Folder(folder);
        if (!f.exists) return [];

        var files = f.getFiles(function (x) {
            return x instanceof File && /\.png$/i.test(x.name);
        });

        files.sort(function (a, b) {
            var an = a.name.toLowerCase();
            var bn = b.name.toLowerCase();
            if (an < bn) return -1;
            if (an > bn) return 1;
            return 0;
        });

        return files;
    }

    function getAllFilesBrief(folder, limit) {
        var f = new Folder(folder);
        if (!f.exists) return "";

        var files = f.getFiles();
        var txt = "";
        var count = Math.min(files.length, limit || 30);

        for (var i = 0; i < count; i++) {
            txt += "- " + files[i].name + "\n";
        }

        if (files.length > count) txt += "...\n";

        return txt;
    }

    function removeFolderRecursive(folder) {
        var f = new Folder(folder);
        if (!f.exists) return;

        var files = f.getFiles();
        for (var i = 0; i < files.length; i++) {
            if (files[i] instanceof Folder) {
                removeFolderRecursive(files[i]);
            } else {
                try { files[i].remove(); } catch (e) {}
            }
        }

        try { f.remove(); } catch (e2) {}
    }

    function getUniqueFolder(basePath) {
        var f = new Folder(basePath);
        if (!f.exists) return f;

        var n = 1;
        while (true) {
            var num = ("00" + n).slice(-3);
            var candidate = new Folder(basePath + "_" + num);
            if (!candidate.exists) return candidate;
            n++;
        }
    }

    function copyPngFilesToFolder(pngFiles, destFolderPath) {
        var dest = ensureFolder(destFolderPath);

        for (var i = 0; i < pngFiles.length; i++) {
            var src = pngFiles[i];
            var dst = new File(dest.fsName + "/" + src.name);

            if (!src.copy(dst.fsName)) {
                throw new Error("Failed to copy PNG frame:\n" + src.fsName + "\n->\n" + dst.fsName);
            }
        }

        return dest;
    }

    function buildApngasmCommand(apngExecutable, outApng, pngFiles, delayNum, delayDen) {
        if (!pngFiles || pngFiles.length <= 0) {
            throw new Error("No PNG files were passed to apngasm command builder.");
        }

        /*
        macOS/Homebrew installs the newer apngasm CLI.
        The newer CLI expects output via -o and frame delays in milliseconds:

            apngasm -o output.png frame000.png 83 frame001.png 83 ...

        The old APNG Assembler CLI expects:

            apngasm output.png frame000.png 1 12

        Use the newer -o syntax on macOS, and the legacy syntax on Windows.
        */
        if (isMacOS()) {
            var delayMs = Math.round((delayNum / delayDen) * 1000);
            if (!delayMs || delayMs < 1) delayMs = 100;

            var macCmd = '"' + apngExecutable.fsName + '" -o "' + outApng.fsName + '"';

            for (var i = 0; i < pngFiles.length; i++) {
                macCmd += ' "' + pngFiles[i].fsName + '" ' + delayMs;
            }

            return macCmd;
        }

        var firstFrame = pngFiles[0];
        var cmd = '"' + apngExecutable.fsName + '" "' + outApng.fsName + '" "' + firstFrame.fsName + '" ' + delayNum + " " + delayDen;
        return cmd;
    }

    function showTemplateHelp() {
        alert(
            "This tool internally uses the following Output Module Template.\n\n" +
            REQUIRED_TEMPLATE + "\n\n" +
            "If automatic creation fails, create it manually in After Effects.\n\n" +
            "Recommended settings:\n" +
            "Format: PNG Sequence\n" +
            "Channels: RGB + Alpha\n" +
            "Depth: Millions of Colors+\n" +
            "Color: Straight / Unmatted\n\n" +
            "Note:\n" +
            "Depth must not be Trillions of Colors+."
        );
    }

    function showApngasmHelp() {
        var msg = "apngasm is required.\n\n";

        if (isMacOS()) {
            msg += "macOS recommended install:\n";
            msg += "  brew install apngasm\n\n";
            msg += "Common paths:\n";
            msg += "  Apple Silicon: /opt/homebrew/bin/apngasm\n";
            msg += "  Intel Mac:     /usr/local/bin/apngasm\n";
        } else if (isWindows()) {
            msg += "Windows requires apngasm.exe.\n\n";
            msg += "Download the command-line binary package that contains apngasm.exe.\n";
            msg += "Do not select apngasm_gui.exe.\n";
        } else {
            msg += "Set the path to the apngasm command-line executable.\n";
        }

        alert(msg);
    }

    function buildUI(thisObj) {
        var pal = (thisObj instanceof Panel)
            ? thisObj
            : new Window("palette", SCRIPT_NAME + " " + VERSION, undefined, { resizeable: true });

        if (!pal) return pal;

        var settings = readSettings();

        pal.orientation = "column";
        pal.alignChildren = ["fill", "top"];
        pal.spacing = 8;
        pal.margins = 10;

        var title = pal.add("statictext", undefined, "AE APNG Exporter for 3DVista v" + VERSION);
        title.graphics.font = ScriptUI.newFont(title.graphics.font.name, "BOLD", 14);

        var osInfo = pal.add("statictext", undefined, "OS: " + $.os);
        osInfo.characters = 70;

        var compGroup = pal.add("group");
        compGroup.orientation = "row";
        compGroup.alignChildren = ["left", "center"];
        compGroup.add("statictext", undefined, "Active comp:");
        var compName = compGroup.add("statictext", undefined, "-");
        compName.characters = 35;
        var compFpsLabel = compGroup.add("statictext", undefined, "FPS: -");
        compFpsLabel.characters = 12;
        var btnRefresh = compGroup.add("button", undefined, "Refresh");

        var apngGroup = pal.add("panel", undefined, isWindows() ? "apngasm.exe" : "apngasm");
        apngGroup.orientation = "column";
        apngGroup.alignChildren = ["fill", "top"];
        apngGroup.margins = 8;

        var apngRow = apngGroup.add("group");
        apngRow.orientation = "row";
        apngRow.alignChildren = ["fill", "center"];
        var apngPath = apngRow.add("edittext", undefined, settings.apngasm);
        apngPath.characters = 58;
        var btnBrowseApng = apngRow.add("button", undefined, "Browse");
        var btnAutoApng = apngRow.add("button", undefined, "Auto");
        var btnApngHelp = apngRow.add("button", undefined, "Help");

        var settingsPanel = pal.add("panel", undefined, "Settings");
        settingsPanel.orientation = "column";
        settingsPanel.alignChildren = ["fill", "top"];
        settingsPanel.margins = 8;

        var row1 = settingsPanel.add("group");
        row1.orientation = "row";

        var useCompFps = row1.add("checkbox", undefined, "Use composition FPS");
        useCompFps.value = settings.useCompFps;

        row1.add("statictext", undefined, "Manual FPS");
        var fpsText = row1.add("edittext", undefined, String(settings.fps));
        fpsText.characters = 6;

        var keepFrames = settingsPanel.add("checkbox", undefined, "Keep PNG sequence");
        keepFrames.value = settings.keepFrames;

        var autoCreate = settingsPanel.add("checkbox", undefined, "Auto-create required PNG template");
        autoCreate.value = settings.autoCreateTemplate;

        var templateInfo = settingsPanel.add("statictext", undefined, "Template: " + REQUIRED_TEMPLATE + " / PNG Sequence / RGB+Alpha / Millions+", { multiline: true });
        templateInfo.minimumSize.height = 32;

        var btnGroup = pal.add("group");
        btnGroup.orientation = "row";
        var btnExport = btnGroup.add("button", undefined, "Export APNG");
        var btnSave = btnGroup.add("button", undefined, "Save Settings");
        var btnHelp = btnGroup.add("button", undefined, "Template Help");

        var logPanel = pal.add("panel", undefined, "Log");
        logPanel.orientation = "column";
        logPanel.alignChildren = ["fill", "fill"];
        logPanel.margins = 8;

        var logBox = logPanel.add("edittext", undefined, "", { multiline: true, scrolling: true });
        logBox.preferredSize = [790, 300];

        function log(msg) {
            logBox.text += msg + "\n";
            try {
                logBox.active = true;
                logBox.selection = logBox.text.length;
            } catch (e) {}
        }

        function refreshCompName() {
            var c = getActiveComp();
            compName.text = c ? c.name : "-";
            compFpsLabel.text = c ? ("FPS: " + String(Math.round(c.frameRate * 1000) / 1000)) : "FPS: -";
        }

        function updateFpsUi() {
            fpsText.enabled = !useCompFps.value;
        }

        function currentSettings() {
            return {
                apngasm: apngPath.text,
                fps: parseFloat(fpsText.text) || DEFAULT_FPS,
                useCompFps: useCompFps.value,
                keepFrames: keepFrames.value,
                autoCreateTemplate: autoCreate.value
            };
        }

        btnRefresh.onClick = refreshCompName;
        useCompFps.onClick = updateFpsUi;

        btnBrowseApng.onClick = function () {
            var f = File.openDialog(isWindows() ? "Select apngasm.exe" : "Select apngasm executable");
            if (f) apngPath.text = f.fsName;
        };

        btnAutoApng.onClick = function () {
            var detected = detectApngasmPath();
            apngPath.text = detected;
            log("Detected apngasm path: " + detected);
        };

        btnApngHelp.onClick = showApngasmHelp;

        btnSave.onClick = function () {
            writeSettings(currentSettings());
            log("Settings saved.");
        };

        btnHelp.onClick = showTemplateHelp;

        btnExport.onClick = function () {
            try {
                logBox.text = "";
                refreshCompName();

                var comp = getActiveComp();
                if (!comp) {
                    alert("Select or activate a composition first.");
                    return;
                }

                var s = currentSettings();
                writeSettings(s);

                var apngExecutable = new File(s.apngasm);
                if (!apngExecutable.exists) {
                    var hint = "";

                    if (isMacOS()) {
                        hint =
                            "\n\nmacOS install:\n" +
                            "brew install apngasm\n\n" +
                            "Apple Silicon path:\n/opt/homebrew/bin/apngasm\n\n" +
                            "Intel Mac path:\n/usr/local/bin/apngasm";
                    } else if (isWindows()) {
                        hint =
                            "\n\nWindows requires apngasm.exe.\n" +
                            "Select the command-line executable, not apngasm_gui.exe.";
                    }

                    alert("apngasm executable was not found.\n\n" + s.apngasm + hint);
                    return;
                }

                var outRoot = Folder.selectDialog("Select APNG output folder");
                if (!outRoot) return;

                var baseName = sanitizeFileName(comp.name);

                /*
                v1.1.2:
                Render and assemble in a conservative temporary path.
                Some macOS/Homebrew apngasm builds reject output paths with spaces,
                e.g. "Comp 1_apng.png". Final files are copied back after assembly.
                */
                var tempRoot = ensureFolder(Folder.temp.fsName + "/AE_APNG_Exporter");
                var stamp = String((new Date()).getTime());
                var workFolder = ensureFolder(tempRoot.fsName + "/" + baseName + "_" + stamp + "_png_sequence");

                var framePattern = workFolder.fsName + "/" + baseName + "_[#####].png";
                var tempApng = new File(tempRoot.fsName + "/" + baseName + "_" + stamp + "_apng.png");

                var outApng = new File(outRoot.fsName + "/" + baseName + "_apng.png");

                var n = 1;
                while (outApng.exists) {
                    var num = ("00" + n).slice(-3);
                    outApng = new File(outRoot.fsName + "/" + baseName + "_apng_" + num + ".png");
                    n++;
                }

                var exportFrameRate = s.useCompFps ? comp.frameRate : s.fps;
                var delay = frameRateToDelayParts(exportFrameRate);

                log("Comp: " + comp.name);
                log("OS: " + $.os);
                log("apngasm: " + apngExecutable.fsName);
                log("Comp frame rate: " + comp.frameRate);
                log("APNG frame rate source: " + (s.useCompFps ? "Composition" : "Manual"));
                log("APNG delay: " + delay.num + "/" + delay.den + " sec per frame");
                log("Output folder: " + outRoot.fsName);
                log("Temporary PNG sequence pattern: " + framePattern);
                log("Temporary APNG: " + tempApng.fsName);
                log("Final APNG: " + outApng.fsName);

                var rqItem = app.project.renderQueue.items.add(comp);
                try { rqItem.applyTemplate("Best Settings"); } catch (e1) {}

                var om = rqItem.outputModule(1);
                applyOrCreateTemplate(om, s.autoCreateTemplate, log);

                om = rqItem.outputModule(1);
                om.applyTemplate(REQUIRED_TEMPLATE);

                if (!isGoodPngMillionsAlpha(om)) {
                    logOutputModuleSummary(om, log, "Final Output Module is invalid:");
                    throw new Error(
                        "The Output Module is not PNG Sequence / RGB+Alpha / Millions+.\n\n" +
                        "Check the template settings manually."
                    );
                }

                om.file = new File(framePattern);

                log("Rendering PNG sequence...");
                app.project.renderQueue.render();

                var pngFiles = getPngFiles(workFolder.fsName);
                log("PNG files found: " + pngFiles.length);

                if (pngFiles.length <= 0) {
                    var brief = getAllFilesBrief(workFolder.fsName, 30);
                    throw new Error(
                        "No PNG sequence was found.\n\n" +
                        "Output folder:\n" + workFolder.fsName + "\n\n" +
                        "Files in folder:\n" + (brief ? brief : "none")
                    );
                }

                var cmd = buildApngasmCommand(apngExecutable, tempApng, pngFiles, delay.num, delay.den);

                log(isMacOS() ? "Running apngasm with macOS -o syntax..." : "Running apngasm with legacy syntax...");
                log(cmd);

                var result = system.callSystem(cmd);
                if (result && result !== "") log(result);

                if (!tempApng.exists) {
                    throw new Error("APNG was not created. Check the apngasm output.");
                }

                if (!tempApng.copy(outApng.fsName)) {
                    throw new Error("Failed to copy APNG to final output folder.\n\n" + outApng.fsName);
                }

                log("Copied APNG to final output:");
                log(outApng.fsName);

                if (s.keepFrames) {
                    var finalFramesBase = outRoot.fsName + "/" + baseName + "_png_sequence";
                    var finalFramesFolder = getUniqueFolder(finalFramesBase);
                    copyPngFilesToFolder(pngFiles, finalFramesFolder.fsName);
                    log("Copied PNG sequence to final output:");
                    log(finalFramesFolder.fsName);
                }

                log("Cleaning temporary files...");
                try { tempApng.remove(); } catch (cleanup1) {}
                removeFolderRecursive(workFolder);

                log("Done.");
                log("Created: " + outApng.fsName);

                alert("APNG export completed.\n\n" + outApng.fsName);

            } catch (err) {
                alert("Error:\n\n" + err.toString());
                log("[ERROR] " + err.toString());
            }
        };

        refreshCompName();
        updateFpsUi();

        pal.layout.layout(true);
        pal.layout.resize();

        pal.onResizing = pal.onResize = function () {
            this.layout.resize();
        };

        return pal;
    }

    var panel = buildUI(thisObj);
    if (panel instanceof Window) {
        panel.center();
        panel.show();
    }

})(this);
