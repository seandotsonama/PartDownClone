# Run the starter or adapt it

The starter handles CAD export, browser packaging, viewer controls, frame capture and encoding. For a new machine the coding model writes the design and its `scene.mjs`. This is an authoring workflow. There is no text-to-machine executable or general assembly solver inside the viewer.

## Runtime

The finished HTML opens directly in a WebGL 2 browser. The films play without the CAD tools. For authoring, look for the following tools first. Reuse a compatible local installation when possible. Use an isolated project and respect the host's authorization rules before installing missing software.

| Tool | Purpose | Tested configuration |
|---|---|---|
| [PartUp](https://github.com/pzfreo/partup/releases) | Partdown 2 validation and STEP | `partup` 0.2.19 on PATH |
| [FreeCAD](https://www.freecad.org/) | STEP input and tessellation | FreeCAD 1.1.4 Python 3.11 with `FreeCAD`, `Part` and `MeshPart` |
| Node.js, Three.js and esbuild | Bundle the local viewer | Node 25.9.0, Three.js 0.186.1 and esbuild 0.28.2 |
| Playwright and Chromium | Render deterministic browser frames | Playwright 1.62.1 with a local headless Chromium and WebGL 2 |
| [FFmpeg](https://ffmpeg.org/) and ffprobe | H.264 video and decoded frame checks | FFmpeg 7.1 with libx264 |

This version list describes the tested macOS host. Adapt path syntax to the host. Use this project only with source and JavaScript you trust.

## First build

Work in a fresh folder. The commands below use a POSIX shell. Start at the unzipped skill root. Build the [swing clamp](../assets/clamp/Prompt.md) first. The [welding cell](workcells.md) is a separate workcell study with its own schedule, robot data and finished viewer.

```sh
SKILL="$PWD"
mkdir demo
cp -R "$SKILL/scripts" "$SKILL/assets/clamp/." demo/
cd demo
partup --version
ffmpeg -version
ffprobe -version
node --version
```

Use the Python interpreter that can import FreeCAD. For example, the tested macOS installation uses these paths.

```sh
export FCPY="/Applications/FreeCAD.app/Contents/Resources/bin/python"
export PYTHONPATH="/Applications/FreeCAD.app/Contents/Resources/lib"
"$FCPY" -c 'import FreeCAD, Part, MeshPart; print(FreeCAD.Version()[:3])'
```

If the project lacks the JavaScript tools and installation is authorized, provision them locally. A matching browser can be provided by Playwright or via the environment variable `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` pointing to an existing compatible executable.

```sh
npm install --no-save --no-package-lock three@0.186.1 esbuild@0.28.2 playwright@1.62.1
npx playwright install chromium
```

Run these from the project directory. Rebuilding replaces generated files in `build/`. Keep separate project or revision directories for approved versions.

```sh
"$FCPY" scripts/build.py
node scripts/record.mjs proof
```

Open `build/Viewer.html`. Exercise the timeline and phone layout, then inspect the three JPEGs per shot in `build/proof/`. Check the labels and camera at each handoff. After any correction, rebuild and review again. Use a fresh proof folder after changing the shot count so old images cannot be mistaken for new ones.

```sh
node scripts/record.mjs full
node scripts/record.mjs highlights
```

Expected clamp outputs are ten STEP files in `build/STEP/`, one offline viewer, `build/full.mp4` with 270 frames and `build/highlights.mp4` with 247 frames. The 9 s full film uses the overview. The 8.23 s cut changes views and accelerates the return to 1.25×. The recorder checks decoded frame count, dimensions, duration, frame rate, codec and pixel format. Inspect the movies visually as well.

## Adapt to another description

- **Single part.** In a new project copy `scripts/` and put exactly one `.part` in `Partdown/`. Omit `scene.mjs`. For a trial use `assets/clamp/Partdown/arm.part`. The default camera orbits the part over eight seconds and reports PartUp dimensions.
- **Assembly.** Start from the clamp's [scene file](../assets/clamp/scene.mjs) for an assembly exported at a known pose. The clamp identifies its unique designs by matching solid volumes and checks its expected body counts. This works for the example. For equal-volume components in a new job, map explicit instance IDs to local meshes and frames. Never infer general identity from volume or STEP ordering.
- **Workcell.** Create the process model for the brief. Read [the workcell patterns](workcells.md) for multi-station logic, data flow, validation and recordings. Run just the requested cuts for long sequences.

## Viewer contract

Place the project's inputs under `Partdown/` in a flat directory with distinct stems and relative part references. Store optional project attributions in `Credits.txt`. The builder verifies all sources, tessellates each solid, embeds the CAD text, meshes and notices, and bundles `scene.mjs` with Three.js into the offline viewer.

| Input to `export function create({T,cad,mesh,root})` | Meaning |
|---|---|
| `T` and `root` | Three.js and the group to which the project adds its visible objects. Use Z up and mm. |
| `cad['name.part']` or `cad['name.asm']` | Source text under `source`, exact `dimensions` in mm, and `bodies` with each solid's `center`, `volume`, `xyz` and `indices`. An assembly has baked placements. |
| `mesh(body, color)` | Makes one renderable mesh. Add it to a joint group or the root. Reuse geometry for repeated instances. |

Return an object with these fields. The [clamp example](../assets/clamp/scene.mjs) is a complete implementation.

| Field | Example or rule |
|---|---|
| `title` and `duration` | Human-readable name and positive cycle duration in seconds. |
| `stages` | Sorted pairs `[startSeconds, label]` starting at zero. Each becomes a seek button. |
| `update(t)` | Set every relevant transform, owner, visibility and effect at absolute time `t`. Return a short live measurement or count. The first pose must have visible geometry. |
| `cameras` | Entries `[label, [eyeX,eyeY,eyeZ], [lookX,lookY,lookZ]]`. Camera zero is the full-cycle view. |
| `highlights` | Shots `[startSeconds, endSeconds, zeroBasedCameraIndex, playbackRate]`. For example `[30, 50, 1, 4]` uses the second camera to show 20 simulated seconds in five seconds. |
| `floorZ` | Optional elevation of the shadow receiver. Set it below the lowest moving feature. |

Use model-specific assertions in the scene or a separate check. The recorder's seek comparison checks the readout only. Validate physical poses independently. For large jobs avoid duplicating detailed assemblies and their part meshes. Export one indexed mesh per distinct part, instance it by ID, and keep the assembly transforms in a separate data file. Preserve source, license and material information with external meshes.

## Recover from failures

| Symptom | Next check |
|---|---|
| PartUp rejects a source | Run `partup check FILE --json`. Check joint frames, parameter range, referenced paths and units. Fix the source. |
| A hole or placement is wrong | Compare the source and verified STEP first. Check axis direction, the local origin and whether a placement was applied twice. |
| Motion works only in forward play | Recompute ownership, position, visibility and counts from absolute simulation time. Test after seeking past a transfer and back. |
| Viewer is blank | Inspect the first browser error. Confirm WebGL 2 and the model's initial bounds. Run the recorder only against a freshly built HTML. |
| Movie capture fails | Check the Chromium executable, WebGL, PNG or JPEG frame output and FFmpeg's libx264 encoder. Preserve the working viewer and report the failed stage. |

For handoff include `Partdown/`, the project prompt, `scene.mjs` if used, `scripts/`, any required asset data and credits, the tool versions and rebuild commands, and the verified outputs. Exclude local caches and `node_modules`. Run from an extracted copy.
