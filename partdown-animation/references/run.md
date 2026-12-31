# Run the starter or adapt it

The starter handles CAD export, browser packaging, motion checks, viewer controls, frame capture and encoding. For a new machine the coding model writes the design and its `scene.mjs`. This is an authoring workflow. There is no text-to-machine executable or general assembly solver inside the viewer.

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

Expected clamp outputs are ten STEP files in `build/STEP/`, one offline viewer, `build/full.mp4` with 270 frames and `build/highlights.mp4` with 247 frames. The 9 s full film uses the overview. The 8.23 s cut changes views and accelerates the return to 1.25×. The builder checks the candidate viewer in offline Chromium before replacing the HTML. The recorder repeats that check before proofs, full movies and highlights, then checks decoded frame count, dimensions, duration, frame rate, codec and pixel format. Run `node scripts/record.mjs check` to validate an existing build without recording. Inspect the movies visually as well.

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
| `physics` | Required for every custom scene. See the contract below. The built-in one-part inspection checks that the subject remains fixed. |
| `floorZ` | Optional elevation of the shadow receiver. Set it below the lowest moving feature. |

## Required checks for a custom scene

Use the [clamp scene](../assets/clamp/scene.mjs) as a working example. Give each physical mesh under `root` a unique, stable `name`. Keep the same mesh and vertex correspondence across the cycle. Reuse geometry across mesh objects. Keep individual workpiece IDs even for simultaneous moves. The starter expects a separate mesh per solid. If a renderer uses GPU instancing, remeshing or a solver outside the viewer, supply equivalent checks on the actual instances and geometry before export.

The [checker](../scripts/physics.mjs) advances `update(t)` without drawing. It measures world vertices, checks pairs, looks for crossings between disjoint endpoints and compares event snapshots on reverse seek and reset. Its interval test interpolates bounds linearly. Curved, deforming and very fast motion needs a sufficiently fine step or a separate continuous test. Keep the physical geometry present during cutaways. Validate changes in shape, process timing, contact and ownership in the scene. A general mesh check cannot infer what a tool is meant to do.

Return the following in `physics` for every custom scene.

| Field | Required behavior |
| --- | --- |
| `events`, `hz`, `maxTravel` | List every process transition in seconds. Stages, shot boundaries, start and end are also tested. Set the rate to at least 60 Hz, the default. Limit each vertex's travel per sample in mm. Choose the rate and bound from speed, radius, relative motion and the smallest clearance feature. The clamp uses 120 Hz and 1.5 mm. |
| `tolerance` | Maximum justified numerical contact error in mm. The clamp uses 0.02 mm. Derive this for the new geometry. |
| `active(id,t)` | Optional. Return true over the mesh's actual lifetime. Default is always present. Unexpected disappearance fails. Keep stock, held and joined parts active until their real exit. |
| `refine(a,b,t,boxA,boxB)` | Optional. For overlapping bounds return measured signed surface separation in mm, positive for clearance. Unknown pairs and excessive penetration fail. For a fixed fit verified in CAD, confirm the relative transform stays fixed. For a moving fit, check the bore, axis and depth. Never return a blanket zero. |
| `inspect(t,boxes)` | Assert operation-specific invariants using actual poses. `boxes` maps active IDs to world bounds. Throw on failure. Return JSON data containing the three fields below and any other state required for deterministic seek comparisons, such as owners, active grips, joint membership and counts. |
| `faults` | Supply cases of the form `{at, inject, expect}` for each applicable failure mode. At the given time in seconds, `inject()` temporarily changes the evaluated pose or process and returns a function to undo it. `expect` is the specific expected error prefix. The checker verifies the fault and restores the original state. |

The return value of `inspect` must include all three fields. Use empty collections only for mechanisms that lack the corresponding operation.

- **contacts** maps each contact required at this instant to its measured signed gap in mm. Select expected contacts from the process schedule so a missed contact still gets measured. Check overlap of the actual contact patches, approach direction and force constraints supplied in the brief. A zero gap on one axis alone cannot prove contact.
- **completed** lists unique IDs of irreversible operations observed on the parts, such as a deposited mark, first weld or sealed edge. Retain the history for this cycle after discharge. A duplicate or missing completion fails. Check expected times, actual geometry and participating IDs in `inspect`. Keep temporary states such as jaw closure separate.
- **flights** maps each freely falling ID to `{origin, velocity, seconds, center}`. Use measured world centers of mass in mm, release velocity in mm/s, and elapsed physical seconds from release. The checker tests free motion under 9,810 mm/s² down world Z. Use independent release data. After impact check contact, separation, rebound and eventual rest against the surrounding solids. For different units or gravity, convert the measurements or implement the corresponding equation and verify the changed model.

Read the check summary in the build log. A failure must stop final export. Resolve the reported contact or missing evidence, rebuild and repeat the checks. Keep the original approved output separate until the new viewer and movies pass. Include the check code, results, allowed contacts and coverage limits with each handoff.

## Recover from failures

| Symptom | Next check |
|---|---|
| PartUp rejects a source | Run `partup check FILE --json`. Check joint frames, parameter range, referenced paths and units. Fix the source. |
| A hole or placement is wrong | Compare the source and verified STEP first. Check axis direction, the local origin and whether a placement was applied twice. |
| Motion works only in forward play | Recompute ownership, position, visibility and counts from absolute simulation time. Test after seeking past a transfer and back. |
| Viewer is blank | Inspect the first browser error. Confirm WebGL 2 and the model's initial bounds. Run the recorder only against a freshly built HTML. |
| Movie capture fails | Check the Chromium executable, WebGL, PNG or JPEG frame output and FFmpeg's libx264 encoder. Preserve the working viewer and report the failed stage. |

For handoff include `Partdown/`, the project prompt, `scene.mjs` if used, `scripts/`, any required asset data and credits, the tool versions and rebuild commands, and the verified outputs. Exclude local caches and `node_modules`. Run from an extracted copy.
