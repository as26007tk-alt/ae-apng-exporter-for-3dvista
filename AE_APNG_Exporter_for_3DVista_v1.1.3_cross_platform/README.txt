AE APNG Exporter for 3DVista
Version: 1.1.3
Platform: Windows / macOS
License: MIT

Overview
--------
AE APNG Exporter for 3DVista is an After Effects ScriptUI panel that exports the active or selected composition as an APNG file.

It is designed mainly for creating animated hotspot icons for 3DVista.

Workflow:

    After Effects composition
    -> PNG sequence
    -> apngasm
    -> APNG

Version 1.1.3 note:

    macOS/Homebrew uses the newer apngasm CLI syntax.
    v1.1.3 uses this command format on macOS:

        apngasm -o output.png frame000.png 83 frame001.png 83 ...

    Frame delays are passed in milliseconds.

    Windows keeps the legacy APNG Assembler syntax:

        apngasm output.png frame001.png delay_num delay_den

    v1.1.3 also keeps the v1.1.2 safe temporary path workflow.


Important: apngasm is required
------------------------------
This tool does not include APNG encoding by itself.
It uses the command-line version of APNG Assembler.

Windows:

    apngasm.exe

macOS:

    apngasm

Recommended download / install sources:

    APNG Assembler on SourceForge:
    https://sourceforge.net/projects/apngasm/files/

    apngasm on GitHub:
    https://github.com/apngasm/apngasm

macOS Homebrew install:

    brew install apngasm

Common macOS paths:

    Apple Silicon:
    /opt/homebrew/bin/apngasm

    Intel Mac:
    /usr/local/bin/apngasm

Important:

    Do not select only the GUI executable.

    Windows:
    Use apngasm.exe, not apngasm_gui.exe.


Requirements
------------
- Adobe After Effects
- Windows or macOS
- apngasm command-line executable
- PNG Sequence output support in After Effects

Required After Effects preference:

    Edit > Preferences > Scripting & Expressions
    Enable: Allow Scripts to Write Files and Access Network


Installation - Windows
----------------------
Copy the script file to the After Effects ScriptUI Panels folder.

Example for After Effects 2024:

    C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\Scripts\ScriptUI Panels\

Restart After Effects.

Open the panel from:

    Window > AE_APNG_Exporter_CrossPlatform_v1_1_3.jsx


Installation - macOS
--------------------
Recommended method:

    File > Scripts > Install ScriptUI Panel...

Then select:

    AE_APNG_Exporter_CrossPlatform_v1_1_3.jsx

You can also copy it manually to the ScriptUI Panels folder.

Typical After Effects 2024 path:

    /Applications/Adobe After Effects 2024/Scripts/ScriptUI Panels/

Restart After Effects.

Open the panel from:

    Window > AE_APNG_Exporter_CrossPlatform_v1_1_3.jsx


macOS apngasm setup
-------------------
If Homebrew is installed:

    brew install apngasm

Then set the apngasm path in the panel.

Apple Silicon Mac:

    /opt/homebrew/bin/apngasm

Intel Mac:

    /usr/local/bin/apngasm

If the Auto button detects the correct path, you can use that path.


Quick Start
-----------
1. Open an After Effects project.
2. Select or activate the composition you want to export.
3. Open AE APNG Exporter.
4. Set the path to apngasm.
5. Keep "Use composition FPS" enabled unless you need a custom frame rate.
6. Click "Export APNG".
7. Select the output folder.
8. The tool exports a PNG sequence, then assembles it into an APNG file.


Recommended Composition Settings
--------------------------------
For 3DVista hotspot icons, a compact square composition is recommended.

Typical settings:

    Size: 128 x 128, 256 x 256, or 512 x 512
    Background: Transparent
    FPS: 12, 15, or 24
    Duration: 1 to 2 seconds

For smaller file size:

    128 x 128 or 256 x 256
    12 or 15 fps
    short loop duration


Output Module Notes
-------------------
The tool creates and uses the following internal After Effects Output Module Template:

    APNG_PNG_ALPHA_8BPC_V2

Expected Output Module settings:

    Format: PNG Sequence
    Channels: RGB + Alpha
    Depth: Millions of Colors+
    Color: Straight / Unmatted

The tool avoids 16-bit PNG Sequence templates because they may produce:

    Trillions of Colors+

For this tool, "Millions of Colors+" is usually the correct setting.


Output Files
------------
The tool creates:

    <composition_name>_apng.png

It may also create a temporary PNG sequence folder:

    <composition_name>_png_sequence/

If "Keep PNG sequence" is enabled, the PNG sequence folder will remain.
If it is disabled, the folder will be removed after APNG creation.


Troubleshooting
---------------

1. apngasm was not found

Check that you selected the command-line executable.

Windows:

    apngasm.exe

macOS:

    apngasm


2. macOS says permission denied

If you downloaded apngasm manually, it may not have execute permission.

In Terminal, run:

    chmod +x /path/to/apngasm

Homebrew installation usually does not need this.


3. APNG was not created

Check the log inside the panel.
Also confirm that the PNG sequence was actually exported.


4. The output module is not PNG Sequence / RGB+Alpha / Millions+

Open After Effects Output Module Settings manually and verify that PNG Sequence with alpha is available.


5. After Effects blocks script file access

Enable:

    Edit > Preferences > Scripting & Expressions
    Allow Scripts to Write Files and Access Network


Support
-------
This tool is free to use.

If it helps your workflow, optional sponsorship is appreciated.
Sponsorship is not required to use the tool and does not unlock additional features.


Disclaimer
----------
This is not an official Adobe or 3DVista tool.

Adobe After Effects is a trademark of Adobe.
3DVista is a trademark of its respective owner.
apngasm / APNG Assembler is a third-party tool.

Use this tool at your own risk.
Always test output files before using them in production.
