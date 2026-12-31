# Run the starter or adapt it

The starter handles CAD export, browser packaging, mandatory physics checks, viewer controls, frame capture and encoding. The swing clamp uses a Partdown assembly and a [motion timeline](../assets/clamp/motion.json). It runs without project-specific JavaScript.

## Runtime

The finished HTML opens directly in a WebGL 2 browser. The films play without the CAD tools. For authoring, look for the following tools first. Reuse a compatible local installation when possible. Use an isolated project and respect the host's authorization rules before installing missing software.

| Tool | Purpose | Tested configuration |
|---|---|---|
| [PartUp](https://pypi.org/project/partup/0.2.23/) | Partdown 2 validation, assembly contract, placements and STEP | `partup` 0.2.23 on PATH |
| [FreeCAD](https://www.freecad.org/) | STEP input and tessellation | FreeCAD 1.1.4 Python 3.11 with `FreeCAD`, `Part` and `MeshPart` |
| Node.js, Three.js and esbuild | Bundle the local viewer | Node 25.9.0, Three.js 0.186.1 and esbuild 0.28.2 |
| Playwright and Chromium | Render deterministic browser frames | Playwright 1.64.1 with a local headless Chromium and WebGL 2 |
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

Copy all current scripts together before starting a revision. The builder embeds a fingerprint of the actual checker source in the viewer. The recorder compares it with its local checker before checking motion, making proofs or recording either film. A missing or different fingerprint requires a fresh build. A failed check leaves the last accepted viewer or film in place. A matched pair of archived scripts and viewer cannot discover later releases on its own.

## Adapt to another description

- **Single part.** In a new project copy `scripts/` and put exactly one `.part` in `Partdown/`. Omit `scene.mjs`. For a trial use `assets/clamp/Partdown/arm.part`. The default camera orbits the part over eight seconds and reports PartUp dimensions.
- **Assembly.** Put one `.asm` and its sibling parts in `Partdown/`. Use the shared loader below. Omit `scene.mjs`.
- **Workcell.** Create the process model for the brief. Read [the workcell patterns](workcells.md) for multi-station logic, data flow, validation and recordings. Run just the requested cuts for long sequences.

## Automatic assembly playback

Run `partup inspect Partdown/clamp.asm --contract --json` to inspect component files, copies, mount names and joints. The builder also calls `assembly_integrate` through `partup session` to get IDs such as `screws[0]`. PartUp reports frame names in JSON. To obtain their coordinates, the loader measures each mount's origin, +X and +Z in separate in-memory assemblies. The temporary reference solids never enter the project STEP or the viewer.

The viewer places local part meshes by ID. Each child moves with its parent. This supports fixed, revolute, prismatic and cylindrical joints, frame sets, indexed copies, endpoint offsets and the default opposing Z axes. Use numbers or assembly parameter names for part overrides, limits and pose values. A changed part parameter produces a verified export in `build/STEP/variants/`. Use a custom scene for nested or mirrored components, coupled travel or process events.

Edit [motion.json](../assets/clamp/motion.json) in the project root and rerun the builder. Existing projects with `scene.mjs` use the custom path even if a timeline is present.

- `timeline` contains increasing `[seconds, pose, optional stage label]` entries starting at zero. Pose names come from the assembly. The final time sets the duration. Repeat a pose at two times for a hold. An omitted joint coordinate uses its declared position.
- `title`, `cameras` and `highlights` are optional. The camera and cut formats are listed below. Without a motion file the viewer previews the named poses in source order and returns to the first, spending two seconds per transition. An assembly without poses stays at its declared position.
- To extend only the seated hold by half a second, add 0.5 s to every timeline time and cut boundary from 5.1 s onward. Keep the earlier times and all poses unchanged.

## Overlap limit for every animation

Allow general surface overlap up to and including **1.00 mm**. Compare the unrounded depth. A depth of 1.0001 mm fails even if the display rounds it to 1.00 mm. The same limit applies to cached floor penetration and custom renderers. Keep the sampling interval and checks for crossings independent of this allowance. A part passing through a thin guard still fails.

The report lists `overlapLimitMm` separately from `toleranceMm`. The latter comes from `physics.tolerance` and controls measurement errors for required contacts, attachments, roller travel, release trajectories and playback positions. A part hovering above its support must satisfy the specified contact tolerance. Preserve stricter process requirements, including mechanical fits and insertion limits.

## Required checks for automatic assemblies

Every timeline entry is a physics event. The [shared checker](../scripts/physics.mjs) measures the actual solids throughout the cycle, including the intervals around those events and the film cuts. A supplied `motion.json` needs a `physics` object. See the [clamp settings](../assets/clamp/motion.json) for a complete example.

- Set `hz`, `maxTravel` and `tolerance` in samples per second, mm of relative travel per checked interval and mm. Derive them from the motion and geometry. A preview with no motion file uses 120 Hz, 1.5 mm maximum travel, zero contact and position error and no approved fits. Supply the actual contact requirements before delivery.
- List each required vertical contact in `contacts`. Use `part` for the upper solid and `on` for its support. Use an empty list only for a mechanism with no required contact. A single solid uses its PartUp instance ID. For multiple solids append `#1`, `#2` and so on to the instance ID.
- For a centered vertical clamp add its seated `pose`, cylindrical `joint` and required swing `clearance` in mm. Zero lift must correspond to contact and zero angle to alignment. The checks follow the pose through a hold and test penetration, missed contact and a disappearing part.
- `fixedFits` lists individual rigid pairs with overlapping bounds. They require the assembly-wide PartUp `check no_collisions()`, the same rigid mounting and an unchanged relative transform. In `shafts`, specify a vertical `shaft`, its concentric `bores` and adjacent solids under `beside`. The fit check uses the shaft's bottom journal, upper shoulder, bore radii and offsets measured from the local Z axes.
- Use a custom scene for other contact geometries, material transfers, rollers, free motion, joins or any step needing additional checks. Keep the same full-cycle tests. Never disable a check to make an interference disappear.

From the skill root with the same tools and local `node_modules`, run `node tests/clamp.mjs`. The test builds two clean copies and opens them offline. One uses the original slotted workpiece. The other uses a rectangular workpiece with the same volume as the arm. It compares all twelve meshes against PartUp in three poses, checks mid-swing clearance, seated contact, direct and backward seeks and return, and verifies that the intended faults were detected. The same command covers a rotating tool and a hidden guard, a slipping workpiece, a roller, a drop, a driven load and a loose item settling in a moving container. It rejects undeclared ramps, abrupt starts, unsupported or rotating contents, a short observation window and a bad saved pose after playback ends. These samples do not establish continuous collision clearance.

## Custom scene contract

Place the project's inputs under `Partdown/` in a flat directory with distinct stems and relative part references. Store optional project attributions in `Credits.txt`. For a custom scene the builder verifies all sources, tessellates each solid, embeds the CAD text, meshes and notices, and bundles `scene.mjs` with Three.js into the offline viewer.

| Input to `export function create({T,cad,mesh,root})` | Meaning |
|---|---|
| `T` and `root` | Three.js and the group to which the project adds its visible objects. Use Z up and mm. |
| `cad['name.part']` or `cad['name.asm']` | Source text under `source`, exact `dimensions` in mm, and `bodies` with each solid's `center`, `volume`, `xyz` and `indices`. An assembly has baked placements. |
| `mesh(body, color)` | Makes one renderable mesh. Add it to a joint group or the root. Reuse geometry for repeated instances. |

Return an object with these fields.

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

Give every physical mesh under `root` a stable unique name and preserve mesh identity and vertex correspondence. Keep each loose workpiece separate through a simultaneous pick. For GPU instancing, remeshing or a separate renderer, provide equivalent executable tests on the real geometry and instance transforms. Follow the [mandatory checks](../SKILL.md#mandatory-physics-and-pass-through-checks) before replacing the viewer and before each recording.

The [checker](../scripts/physics.mjs) calls `update(t)` at absolute simulation times. It measures world vertices at regular samples, exact events, both sides of events, interval midpoints and every native cached pose. It subdivides for the combined travel of the two fastest solids and for nearby narrow features. It also tests linear crossings, compares projected surface extents and checks a deliberate crossing with clear endpoints. It repeats boundary poses in reverse, from reset and at the same time. A callback can be evaluated out of order during subdivision. Derive the whole state from time.

Set these fields on the model's `physics` object. Existing custom projects must add the independent inventory and schedule and rebuild with the current scripts. The assembly loader derives these from the CAD and timeline.

| Field | Required behavior |
| --- | --- |
| `inventory` | Array of all expected mesh names, including future arrivals, tooling, adjacent stock and cutaway geometry. Build it from the specification or CAD list independently of the rendered scene. |
| `events`, `hz`, `maxTravel` | List all motion and process boundaries in seconds. Include releases and impacts. Stages, cuts, fault times and endpoints are added automatically. Use at least 60 Hz. Set the maximum relative travel per accepted interval in mm from the smallest relevant feature, speed and rotation. |
| `tolerance` | Maximum justified contact or position error in mm. Tighten individual checks in `inspect` as needed. Report the physical basis for each fit. |
| `active(id,t)` | Defaults to true. Use a single continuous interval of physical presence, including time under a tool, in a load or inside a package. Every ID must appear. Physical exit is final for this cycle. |
| `cutaway(id,t)` | Defaults to false. Return true only for a present object hidden intentionally for viewing. Set the matching visual state in playback. Its geometry still participates in contacts and collisions. |
| `expected(t)` | Derive required evidence from the brief and timeline. Return arrays of IDs named `contacts`, `completed` and `flights`. Include the expected `owners`, `grips`, `joins`, `counts` and other process values wherever applicable. |
| `inspect(t,boxes)` | Measure actual poses and effects independently. `boxes` maps physically present IDs to world bounds. Throw for any missing support, wrong sequence, limit violation or inadequate clearance. Return the measured data described below. |
| `refine(a,b,t,boxA,boxB)` | For overlapping bounds return the measured signed surface gap in mm for that exact pair and state. Positive means clear. Return `undefined` for unknown pairs so the checker tests projected surfaces. Overlaps deeper than 1.00 mm fail unless a measured fit resolves them. For rigid CAD fits verify an unchanged relative pose. For moving contacts check direction, engagement, depth and release. A blanket zero defeats the check. |
| `ramps` | Declare every conveyor speed change, its rollers and its supported loads. Use an empty array only when there are none. See [conveyor speed changes](#conveyor-speed-changes). |
| `transfers`, `containment` | Declare every handoff, opening and load in a container. See [transfers and containment](#transfers-and-containment). |
| `faults` | Array of `{at, inject, expect}` cases. At the specified second, `inject()` changes a pose or process and returns a function to restore it. Give the specific expected error prefix including the object or operation ID. Verify the repaired scene again. |

### Expected and measured state

Use empty arrays or objects only when an operation is absent. Never fill measured fields from the list of expected outcomes. In `inspect` return these three fields on every call.

- `contacts` maps each required contact to a measured signed gap in mm. Check actual patch overlap, approach direction, force limits where specified and contact before steering. Include required grasp, support and release intervals. A small gap along one axis alone cannot establish contact.
- `completed` lists unique, permanent operation IDs observed on the parts. Include each actual join and each workpiece's own impressions and seals. Keep the history after discharge. Measure lasting effects independently of the tool position.
- `flights` maps each unsupported mesh ID to `{origin, velocity, seconds, center}`. Use world centers of mass in mm, the release velocity in mm/s and elapsed physical seconds. Start at the registered release with zero elapsed time. The release stays fixed until impact. Gravity acts down world Z at 9,810 mm/s². Use actual collision response and measured support after impact.

Supply matching JSON fields from both functions for each applicable process. Include measured owners, counts, polarity, actuator interlocks, contact order, pocket contents and film state. Each `grips` entry maps a held mesh ID to its rigid tool mesh ID. Each `joins` entry maps a completed operation ID to `{at, members}`, with the exact event time and participating mesh IDs. The checker measures relative transforms throughout each grip and join. Normalize both relative orientations before comparing them. A rigid assembly must be able to turn together, and a real displacement or twist must fail. Record the process that joined the parts. A shared gripper or conveyor preserves separate identities. Check receiving support, complete retraction and persistence of every change in `inspect`.

For example, the schedule for a part that must touch a support at 0.5 s can provide the following fields. Derive `part` and `support` from the project's actual IDs. Verify patch alignment and orientation as part of the measurement.

```js
expected(t) {
  return {contacts:t>=.5?['seat']:[],completed:[],flights:[]}
},
inspect(t,boxes) {
  const contacts={}
  if (t>=.5) {
    const a=boxes.get(part),b=boxes.get(support)
    if (['x','y'].some(k=>a.min[k]>=b.max[k]||b.min[k]>=a.max[k])) throw Error('Missed support footprint')
    contacts.seat=a.min.z-b.max.z
  }
  return {contacts,completed:[],flights:{}}
}
```

### Transport and recorded motion

Declare the following on `physics` whenever the mechanism uses them. The [regression examples](../tests/clamp.mjs) exercise both with the same checker as the viewer.

- `rollers` maps each roller or end drum mesh ID to `{center, axis, radius, normal, direction, travel}`. Use the local axle center in mm, the local longitudinal axis and the actual outer radius in mm. Give the contact normal and positive conveying direction as three-vectors in the support frame. Set `support` to a mesh ID for moving equipment. Otherwise the frame is world space. Return signed belt or web travel in mm from `travel(t)`, measured independently of the drum rotation. The checker measures radius, axle location, alignment and surface travel. Verify contact with the product or web separately. Use the actual mesh axes after installation.
- `trajectories` maps each cached discharge mesh ID to `{start, fps, poses, release, impact, floor, contact, maxSpeed, restSpeed}`. Give the start time in simulated seconds, positive native sample rate and world poses `[x,y,z,qx,qy,qz,qw]` of the mesh origin. Use zero-based release and first impact frame indices. Name the horizontal floor mesh and the contact observed at impact and rest. Give a justified speed limit and settling limit in mm/s. The checker compares all poses with playback, checks the floor and speed, and includes rotational motion in the final settling test over up to the last 50 ms of the post-impact data. Verify the rim, landing surface, rebounds, contents, release velocity and final containment against the actual machine. Supply equivalent checks for other floor geometries or multiple changing supports.

### Conveyor speed changes

Declare `physics.ramps` for every custom scene. Use one record per acceleration or deceleration. List all driven drums and every part that travels with the belt, including stock already on it. Give each separate workpiece its own measured support contact in `loads`. Use an empty object for an empty conveyor. The first roller defines the support frame and positive conveying direction. All rollers in the record must describe the same signed belt travel. Drive the animation from one physical motion profile. Derive the expected speed independently from the intended motion.

For example, this belt starts at 0.5 s and reaches 300 mm/s in 0.4 s. The example uses a cubic speed profile and its integrated distance. Set each roller’s `travel` to the specified signed distance. Measure the actual drum rotations and load positions from playback.

```js
const start=.5, end=.9, cruise=300
function travel(t) {
  const u=Math.max(0,(t-start)/(end-start))
  return cruise*(u>=1?t-end+(end-start)/2:(end-start)*u**3*(1-u/2))
}
const ramps=[{
  start,end,rollers:['infeed','outfeed'],loads:{blank1:'support1',blank2:'support2'},
  speed(t) {
    const u=(t-start)/(end-start)
    return cruise*u*u*(3-2*u)
  }
}]
```

- Supply `start` and `end` in seconds. The signed `speed(t)` in mm/s must change over the interval, with the midpoint speed between the endpoints. Split reversals into their physical intervals. The checker compares incremental travel with the mean commanded speed and rejects speed changes outside declared ramps. A constant-speed conveyor present throughout the cycle still needs roller and contact measurements.
- Leave room on each side for two velocity probes. The step is the smallest of 2 ms, one sampling period and one tenth of the ramp. The checker measures the drum surface and each supported load on both sides of the beginning, midpoint and end. Each velocity error must be below **1 mm/s**. Check load travel throughout the ramp within 0.006 mm, independently of the 1 mm overlap allowance. Measure the bearing footprint and signed gap in `inspect`. A product cannot be in free flight during a supported ramp.
- For a changing contact set, a rolling product, a deliberate slip, a curved route or a moving support outside the straight conveyor model, supply equivalent measured tests in the local support frame. Declare actual impacts as transfers and check each receiving contact and velocity change. Never invent acceleration times, friction or impacts to excuse a discontinuity.

### Transfers and containment

Custom scenes also require the arrays `physics.transfers` and `physics.containment`. Declare them from the planned physical operations. Use `[]` only for an absent operation and explain why in the build prompt. The fixed inspection and assembly starter have no loose transfers. Use a custom scene for handling. Rebuild older viewers and copy the current recorder with the checker. [Working examples](../tests/clamp.mjs) exercise the release, moving enclosure and open tube through `verifyMotion`.

**Transfers.** Add a record for every handoff, support release and change of travel regime, including the exit of a chute. A free flight or cached release after time zero must match a record with measured support loss or impact. Start the cycle early enough to measure both sides. Declare any initial airborne pose and velocity separately.

```js
transfers: [{
  part, at, step, center, velocity, speedTolerance,
  support(t, boxes) {
    const edge = boxes.get(gate)
    const load = boxes.get(part)
    return {overlap: edge.max.x - load.min.x, gap: load.min.z - edge.max.z}
  }
}]
```

- Use seconds for `at` and `step`. The checker samples at the event and one and two steps on either side. Keep those poses in the cycle, within one motion regime per side, and use a step no longer than 1/hz. Choose a step resolved by the source motion. The one-sided velocity estimates account for constant acceleration. Independently specify `velocity` as a world vector in mm/s and `speedTolerance` in mm/s. `center` is the local center of mass in mm, defaulting to the mesh origin. Use a new transfer for each additional launch. Include a separate measurement for each co-carried workpiece and verify the relative pose of its attached details.
- For an edge release, return signed bearing overlap and normal gap in mm. Positive overlap means bearing area remains. The example assumes horizontal aligned faces, an independently verified transverse footprint and travel off the positive X edge. For shaped loads measure the actual contacting footprint, including each gate leaf, rail and last supporting roller. Verify contact up to release, zero overlap at release and clearance afterward. The release must immediately lead to a measured flight. Keep the next step inside that flight. If another surface receives the load directly, provide its measured contact ID as `receiver` on the transfer instead. Keep checking all intervening hardware until the receiver supports the load.
- A supported handoff without an edge release still needs velocity, pose and receiving contact checks. Both velocities must match unless a physical strike is declared as `impact: {contact, velocity}`. Here `contact` names a measured impact in `inspect` at that instant and `velocity` gives the expected outgoing vector. Verify impulse direction and rebound independently. Apply continuous forces over time. Never zero lateral speed merely because a part enters a new coordinate frame.

**Openings and containers.** Declare one record per workpiece and wall over the relevant interval. Include applied graphics and other projections. Give each unjoined part its own geometry, path and contacts. Pair checks continue against nearby parts, the outside of the package, tooling, rails and bins.

```js
containment: [
  {part, wall: tube, start: approach, end: clear, axis: [0, 0, 1], loose: false},
  {part, wall: film, start: entry, end: delivered, axis: [0, 0, 1],
   loose: {settle, restSpeed, saved, contacts: supportingContacts, moves: [[entry, landed], [tip, settle]]},
   seal: {start: closing, end: retracted, clearance: measuredToolGap}}
]
```

- Use the actual convex inner surface mesh for a closed volume. With `axis`, specify the through direction in the wall’s local frame for straight openings. The checker clips workpiece triangles to the axial span, including edge intersections at both ends. Each registered part and wall pair needs a unique active interval at a given time. Only this section must fit inside. It tests inward distances to the installed side faces, including when the entire load leaves the bounds. A passage must actually be visited. The inner faces must continue to bound a volume. A face collapsing onto the interior center or reversing sides fails. End planes participate from `seal.start` onward. Verify the supported end and any obstructions in an open region separately. Check legal overhang and a forced side crossing.
- For folds, concave sections, partial openings, very thin material or deforming cavities that cannot be resolved by convex planes, supply `measure(t, partMesh, wallMesh)`. Return `{gap, crossed}` from the actual world-space triangles and their swept path. Use the minimum signed inside gap in mm and a separate boolean for material crossing. Only return `null` when an open axial span has no intersection. A crossing fails at any depth. Resolve the wall behind each contact, including the far side of thin material. Never infer clearance from the object center, precomputed targets or a constant return value. Subdivide for the narrowest wall, opening and relative speed. Include any change of surface shape or topology in replay checks.
- Supply one `loose` record per loose item. Each `contacts` entry must identify measured support for that item, including support from another item where applicable. Require contact or measured free flight. Use `loose: false` for a passage alone or a constrained part with independently verified restraint.
- List `moves` explicitly. Measure each expected shift during loading, tipping, acceleration and impact in a separate interval. Movement of the carrier alone cannot satisfy a shift. For an item already at rest, set `settle` to `start` and use `moves: []` only if no shift is expected.
- Set `end` to the end of playback or the actual final exit of that container. Provide at least 50 ms of settled motion before that endpoint. From `settle` onward require support and a peak surface speed **below 2 mm/s**. Set `restSpeed` to 2 or a tighter limit. Check each vertex relative to the moving container at every interval, including rotation. Center displacement and averages across the interval cannot establish settling.
- For a stored trajectory set `saved: {start, fps, poses}`. Use the actual original world poses, with the same seven coordinates as discharge trajectories. Include the entire track and its native clock, even if the recording ends earlier. The checker compares all poses with playback and tests the last 50 ms of stored motion separately, including rotation in the moving container frame. Both windows need at least 50 ms of measured support. When the saved motion extends past the film, `update`, geometry, contacts and the expected state must remain valid through its final time. For live motion with no saved poses use `saved: null` and state the reason in the build prompt.
- For each sealing or cutting stroke, `seal.clearance(t, boxes)` must measure the minimum positive gap in mm between the full workpiece and the swept tool zone from before closing through retraction. Check the entire load, jaw and blade paths, film registration, seams, cutoff and lasting result independently in `inspect`. State whether the packaging can deform in response to impacts.

### Rejection tests and reporting

Include a visibility fault and test every applicable failure. The checker requires the prefixes `Visibility mismatch for `, `Missed contact ` for changing contacts, `Invalid free fall ` for free flights and `Reversed process change ` for lasting changes, each followed by the affected ID. The checker also requires `Incorrect support release ` for edge releases, `Wall crossing ` for openings and enclosures and `Blocked seal ` for sealing. For loaded ramps inject a displacement along the belt during the ramp and require `Drive slip ` followed by the part ID. For loose contents move an item off its support inside the container and require `Unsupported loose item ` followed by its ID. Report contact in `inspect` only while the measured support exists. Use separate faulty motion variants for abrupt starts, velocity loss, frozen contents, rocking in place and corrupted saved motion. Test co-rotation and real slip separately. Exercise obstruction, crossing between clear endpoints, slippage, early operation, wrong roller rotation and corrupted saved trajectories where relevant. For errors that prevent loading, run a separate broken build in a temporary directory. Confirm that it fails for the intended reason and preserves the previous good file.

Run `node scripts/record.mjs check` against the rebuilt viewer. Report tested bodies, sample rate, intervals, subdivisions, maximum relative travel, replay events, contacts, cached poses, roller checks, ramp and driven load counts, peak drive velocity error, loose item count and peak relative surface speed in mm/s, transfer and enclosure counts, maximum transfer velocity error in mm/s, maximum measured wall overlap in mm and detected faults. The checker cannot infer process intent or certify continuous clearance. A curved or deforming path can need additional event samples, a smaller bound or a dedicated continuous test.

## Recover from failures

| Symptom | Next check |
|---|---|
| PartUp rejects a source | Run `partup check FILE --json`. Check joint frames, parameter range, referenced paths and units. Fix the source. |
| A hole or placement is wrong | Compare the source and verified STEP first. Check axis direction, the local origin and whether a placement was applied twice. |
| Motion works only in forward play | Recompute ownership, position, visibility and counts from absolute simulation time. Test after seeking past a transfer and back. |
| Viewer is blank | Inspect the first browser error. Confirm WebGL 2 and the model's initial bounds. Run the recorder only against a freshly built HTML. |
| Movie capture fails | Check the Chromium executable, WebGL, PNG or JPEG frame output and FFmpeg's libx264 encoder. Preserve the working viewer and report the failed stage. |

For handoff include `Partdown/`, the project prompt, `motion.json` or `scene.mjs` if used, `scripts/`, any required asset data and credits, the tool versions and rebuild commands, and the verified outputs. Exclude local caches and `node_modules`. Run from an extracted copy.
