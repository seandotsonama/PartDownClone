# PartDownClone

Turn a description of a part, mechanism or workcell into editable Partdown CAD, an interactive 3D viewer and an MP4. Use the same instructions with ChatGPT, Gemini or another language model.

**[Download the current skill](partdown-animation.zip)** · [Original examples ZIP](https://github.com/seandotsonama/PartDownClone/releases/latest/download/PartDownClone.zip) · [Copy the build prompt](Partdown-prompt.md) · [Read the skill](partdown-animation/SKILL.md) · [Follow the build guide](partdown-animation/references/run.md)

| Swing clamp | Floor-pan welding cell |
| --- | --- |
| [![Orange clamp swinging over a slotted workpiece](previews/swing-clamp.jpg)](Swing%20clamp/build/full.mp4) | [![Six robots, two welding fixtures and the inspection outfeed](previews/welding-cell.jpg)](Welding/Welding%20cell.mp4) |
| Watch the arm swing 90°, lower 18 mm, clamp and return. [Full cycle](Swing%20clamp/build/full.mp4) · [Close-ups](Swing%20clamp/build/highlights.mp4) | Follow four stampings through 60 spot welds and inspection. [20-second highlights](Welding/Welding%20cell.mp4) |

## Try it in a minute

1. Download and **extract the ZIP**. Keep the folders together. GitHub displays the HTML source, so open the downloaded files on your computer.
2. Open [Swing clamp/build/Viewer.html](Swing%20clamp/build/Viewer.html) in a WebGL 2 browser. Press **Play**, drag to rotate and select **Contact** to inspect the pad. Open **CAD source** and choose `clamp.asm` to see the named poses.
3. Open [Welding/Welding cell.html](Welding/Welding%20cell.html) and jump between operations. Watch the weld count and the number of crossmembers attached to the floor pan.

The included viewers run offline. You can watch the MP4s without installing CAD software or signing in to an AI service.

## Make your own model

Use the [standalone skill ZIP](partdown-animation.zip) for new work and revisions. Copy its current scripts when rebuilding an older project. The recorder checks that the viewer contains the same physics checker. The original examples are historical builds.

Every export requires the [full-cycle checks](partdown-animation/SKILL.md#mandatory-physics-and-pass-through-checks), including hidden equipment, required contacts and paths between samples. General overlap is limited to 1.00 mm. A pass-through fails at any depth. Follow the [assembly guide](partdown-animation/references/run.md#required-checks-for-automatic-assemblies) or the [custom scene guide](partdown-animation/references/run.md#required-checks-for-a-custom-scene). For custom scenes declare all ramps, transfers and containment operations.

- Check [each conveyor speed change](partdown-animation/references/run.md#conveyor-speed-changes), every drum and every supported load. Velocity error must stay below 1 mm/s at the measured points. Verify relative rotation of grips and assemblies.
- Verify [support loss, handoff velocity, openings, moving film and seals](partdown-animation/references/run.md#transfers-and-containment). Each loose item must stay supported and below 2 mm/s relative to its container, including rotation, over the final 50 ms of playback and independently over the final 50 ms of any saved motion.

When a project exposes a reusable physics failure, [include the shared fix and regression in the same change](AGENTS.md).

Start with two small text files. [SKILL.md](partdown-animation/SKILL.md) teaches the model the Partdown syntax, motion workflow and checks. [Partdown-prompt.md](Partdown-prompt.md) is the job request. Replace its bracketed brief with your description. Include dimensions, units, what stays fixed, what moves, the operating sequence and anything the model must preserve.

| Where you work | How to give the model the instructions |
| --- | --- |
| **ChatGPT** | In a new chat, use **+ → Add photos & files** to attach `SKILL.md` if the attachment type is accepted. Paste the edited prompt into the message. If attachments are unavailable, paste the skill as text first. [OpenAI file upload help](https://help.openai.com/en/articles/8555545-file-uploads-faq) |
| **Gemini** | In the web app, use **Add files → Upload files** for the skill, then paste the edited prompt. If **Import code** is available, you can select the extracted `partdown-animation` folder. The full download contains videos and exceeds Gemini's ZIP file-count limit. [Google file upload help](https://support.google.com/gemini/answer/14903178?hl=en) |
| **Other chat or API models** | Paste the skill as instructions, then send the edited prompt as the user message. If the context window is small, start with the prompt and add the relevant CAD example when needed. |
| **A coding agent with a terminal** | Open the extracted folder as its workspace. Ask it to read `partdown-animation/SKILL.md` and `partdown-animation/references/run.md`, then build in a new folder. Give it access to the required tools. |

For an existing mechanism, provide the referenced `.part` and `.asm` files too. If the chat rejects those extensions, paste the contents in separate code blocks headed by their filenames. A model with only chat access can write source code and commands. Producing and verifying the HTML, STEP and MP4 files requires an environment that can run the tools.

### First project to try

Give a coding agent the extracted folder and paste this request. It changes the clamp's timing while preserving the mechanical design.

> Read the Partdown animation skill and its build guide. Copy the swing-clamp starter into a new project. Keep the same CAD, cameras, 90° swing and 18 mm lift. Extend the seated hold by half a second. Keep all travel times the same and shift the later events, camera cuts and end time accordingly. The pad should still be seated at 5.3 seconds and fully open at 9.5 seconds. Deliver the edited prompt, Partdown sources, STEP exports, offline viewer, full-cycle MP4, highlights and build commands. Run the checks you can and list any steps that still need a local tool.

For a new design, replace that example with your own brief. The [clamp prompt](partdown-animation/assets/clamp/Prompt.md) and [welding brief](Welding/Build%20prompt.txt) show the level of detail that helps. Only share material you have permission to upload.

## Build and verify

[PartUp](https://github.com/pzfreo/partup) compiles [Partdown 2](https://pzfreo.github.io/partup/partdown-2/reference/) into STEP geometry. A `.part` defines a reusable design. An `.asm` places instances and describes joints and poses. The shared loader uses PartUp 0.2.23 to place each component by ID. The clamp needs no custom JavaScript. Edit [motion.json](Swing%20clamp/motion.json) to set the timing and cameras, then rebuild. Custom scenes remain available for workcell processes. Three.js renders the scene, and the recorder captures the same motion for video.

Follow the [setup and rebuild guide](partdown-animation/references/run.md) for the tool versions, example folder layout and platform paths. The tested setup uses PartUp, FreeCAD's Python environment, Node.js, Three.js, esbuild, Playwright with Chromium, FFmpeg and ffprobe. Start in `partdown-animation/` when following the guide. Once the example directory and tools are ready, run these commands **inside your working copy**.

```sh
"$FCPY" scripts/build.py
node scripts/record.mjs proof
```

Inspect `build/Viewer.html` and the frames in `build/proof/`. Check that the arm lowers only after it aligns and rises before it swings away. Then render both cuts.

```sh
node scripts/record.mjs full
node scripts/record.mjs highlights
```

The clamp starter produces ten STEP exports and a nine-second full cycle at 30 fps. The timing exercise above should produce 285 frames instead of 270. The welding cell uses a separate motion program. Editing a STEP file or CSV alone will leave its packaged HTML unchanged.

## What's included

| Location | Contents |
| --- | --- |
| [partdown-animation/](partdown-animation/) | Portable skill, build and recording scripts, example CAD and [workcell guide](partdown-animation/references/workcells.md). Copy this folder to use the skill on its own. |
| [Swing clamp/](Swing%20clamp/) | [Editable CAD](Swing%20clamp/Partdown/), [timing and cameras](Swing%20clamp/motion.json), STEP snapshots, an animated GLB, the [adjustable clamp viewer](Swing%20clamp/Swing%20clamp.html), the [arm inspection viewer](Swing%20clamp/build/Swing%20arm.html) and films. |
| [Welding/](Welding/) | [Station layout](Welding/floor_cell.asm), equipment, STEP, [motion schedule](Welding/motion_schedule.json), [robot joint samples](Welding/joint_samples.csv), [weld map](Welding/weld_map.csv), interactive viewer and film. |

The two examples contain **39 distinct part files and 9 assemblies**. The skill includes its own copies so it can travel independently. These examples illustrate machine motion. Production throughput and machine safety require separate engineering validation.

## Sources and credits

The welding study is based on a [realvirtual.io demonstration](https://www.linkedin.com/posts/virtualcommissioning-digitaltwin-industrialautomation-ugcPost-7543277707602862081-uJDD/). Robot selection, dimensions, detailed handoffs and weld locations are concept assumptions. See the [equipment manifest](Welding/Equipment/manifest.json) for sources, changes and credits, including ROS-Industrial, FabKit and the guarding assets. See also the [clamp credits](Swing%20clamp/Credits.txt), [robot license](Welding/Equipment/ABB%20IRB%206640/LICENSE) and [guarding attribution](Welding/Equipment/Guarding/ATTRIBUTION.txt). Retain the applicable license files and embedded notices when redistributing these assets.
