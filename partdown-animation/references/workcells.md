# From a swing clamp to a welding cell

Use the [swing clamp](../assets/clamp/Prompt.md) to learn how an assembly moves. The [floor-pan welding brief](../assets/welding/Build%20prompt.txt) shows how a process changes the workpieces as well as the position of each mechanism.

## Follow one floor assembly

Begin with one pan, `FP01`, and three crossmembers, `XM01` through `XM03`. Keep all four IDs. The loader carries the pan with vacuum and grips the crossmembers on the opposite face of its tool. A shared tool does not physically join the stampings.

| Operation | What to show | Evidence in the example |
|---|---|---|
| Load | R1 picks the pan and all three members before rolling the tool. | [Loader](../assets/welding/loader.asm) and [motion schedule](../assets/welding/motion_schedule.json) |
| Locate | R1 seats the pan first, then the members. Close the fixture after the tool withdraws. | [Fixture](../assets/welding/fixture.asm) and [stampings](../assets/welding/stampings.asm) |
| Join | R2 and R3 make the first set of welds at ST10. Track when each member attaches to the pan. | [Weld map](../assets/welding/weld_map.csv) and [spot gun](../assets/welding/weld_gun.asm) |
| Transfer | R4 carries the joined floor level to ST20. | [Transfer frame](../assets/welding/transfer.asm) |
| Finish and unload | R5 and R6 complete the welds. R4 sets the floor onto the outfeed for inspection. | [Inspection portal](../assets/welding/inspection.asm) and [joint samples](../assets/welding/joint_samples.csv) |

The supplied concept uses 60 distinct spots, with 24 at ST10 and 36 at ST20. Its modeled cycle lasts about 119.55 seconds. The 20-second film shows highlights. Use the schedule's assumptions when explaining this example. Establish new timing and quantities from the next brief.

## Turn the source into an animation

1. Validate [floor_cell.asm](../assets/welding/floor_cell.asm) and its part and assembly dependencies with PartUp. This master represents the station layout. The robot assets and animation data are supplied separately. An exported STEP file is a snapshot.
2. Bind visual objects to the same instance IDs as the motion data. Preserve native link lengths, mounting transforms, tool centers and orientation. The project archive includes the equipment and notices under `Welding/Equipment/`. The skill includes the Partdown files, joint samples, weld map and schedule.
3. Use the attachment intervals to determine the active support for each item. At pickup, compute `inverse(worldFromTool) × worldFromItem`. While held, multiply that relative transform by the current tool transform. At release, preserve the item's world pose. Verify continuous support through each handoff.
4. At each spot, align the electrodes with the named flange. Show tip closure, brief contact and reopening in the order specified by the schedule. Treat light and sparks as illustrations. Record physical joins at the first joining spot for each member. Retain every original ID and its transform.
5. Evaluate state at the requested time. Compute visible spots and joins from the schedule so a backward seek also reverses the corresponding process changes. Use separate timing for playback and camera cuts.

For example, this function accepts parsed rows from the included CSV and time in seconds. It can reconstruct the state after a seek, including spots made by opposing robots at the same time.

```js
function weldState(rows, seconds) {
  const spots = new Set()
  const joined = new Set()
  for (const row of rows) {
    if (Number(row.time_s) > seconds) continue
    spots.add(row.spot)
    if (row.first_join === 'yes') joined.add(row.member)
  }
  return { spots, joined }
}
```

At 32.1562 s, both W01 and W02 are recorded and only XM01 has joined. The next first joins are W09 and W17. The end state has 60 spots and three joined members. These are checks for the supplied example.

## Check a new cell

Apply the [mandatory physics checks](../SKILL.md#mandatory-physics-and-pass-through-checks) to every new cell and revision. Use the [viewer contract](run.md#required-checks-for-a-custom-scene) or enforce equivalent tests in the project renderer. Keep each stamping, tool, robot link and obstruction in the collision check even when the camera cuts away. List all four stampings in the independent inventory. Test them through the roll, simultaneous robot moves and both transfers. Check the relative pose of each held stamping. Compare each actual join with the weld map and retain its member IDs and timestamp through all later moves. For this example, make a missed grip, a premature join and a tool crossing the fixture fail for their respective reasons.

- Compare an editable CAD dimension to a dependent motion target. In the clamp, reducing the reach from 92 to 72 mm should bring the aligned pad 20 mm closer to the pivot. Update any corresponding part defaults or overrides before rebuilding.
- Check the approach, grip, lift, roll, seating, release and tool withdrawal. Verify both the robot links and the carried material. Check the actual mounting and swing axes. A belt drum must rotate around its own fixed longitudinal axis.
- Measure each [conveyor speed change](run.md#conveyor-speed-changes) and the motion of every supported stamping. Require velocity error below 1 mm/s. Normalize relative rotations so a turning assembly retains its measured fit. For loose contents require supported surface speed below 2 mm/s relative to the container over the final 50 ms of playback and separately over the final 50 ms of saved motion.
- Test immediately before, at and after every transfer, joining event and reset. Compare paused, direct and reverse seeks with ordinary playback. Test intermediate poses and deliberate crossings with clear endpoints. Keep the physical geometry of any cutaway guard in those checks. Count parts and check for duplicate locations. Apply the [1 mm general overlap limit](run.md#overlap-limit-for-every-animation). Reject pass-throughs and verify required contacts separately. Report sampling, contact pairs and tolerances.
- Measure the final supporting contact and velocity on both sides of each handoff. Include raised details. Clip carried geometry at openings and check the real inner walls. For cells with packaging or bulk transfers, check every loose item against the moving boundaries and the other items, including relative movement, settling and clearance from sealing or cutting tools. Apply the [transfer and containment checks](run.md#transfers-and-containment) before each export.
- Review the wide shot, gripper close-up, electrode contact and finished product in the encoded film. Describe the result as a concept study unless the evidence supports stronger claims.

The [starter workflow](run.md) rebuilds the clamp. For the existing welding model, open `Welding/Welding cell.html` in the project archive. Its embedded viewer uses the original animation. Editing the CAD or CSV alone does not update that HTML. A new cell needs its own program linking the geometry, schedule and viewer.
