# Reusable Partdown build prompt

Paste the text below into a coding model with access to a working directory. Replace the bracketed description. Attach the skill folder if the model accepts files. This prompt also works as an instruction to an agent that can write its own build scripts.

---

Turn the following brief into editable Partdown 2 CAD, a working interactive 3D animation and a filmed demonstration. Build and test the files in this session where tools allow.

**My brief**

[Describe the part, assembly, or process in ordinary language. Include any drawings, dimensions, equipment, required motion, counts, timing, camera priorities or exclusions you already know.]

**Project boundaries**

Use only my brief, files I provide for this job, approved examples and compatible licensed assets. Keep other jobs out of the source, prompt, viewer, metadata and ZIP. Start the handoff in a clean folder and review the actual archive before delivery.

**How to work**

1. Read the brief and attachments as engineering evidence. Give my latest clarifications priority. Ask only about choices that materially change the mechanism, sequence or deliverables. Identify any assumed dimensions, speeds and materials. If a choice is easy to revise, use a labeled assumption and proceed.
2. First save a project-specific `Build prompt.md`. Make it sufficient for a second engineer to rebuild the scene without this chat. Identify the physical objects, relevant axes, contact points, motion order, completion criteria and sources.
3. Generate real `partdown 2` files. Create one `.part` per distinct custom design, reuse it for instances, and use `.asm` files to define named frames, placements, joint coordinates, limits and poses. Keep stable IDs for separate workpieces. Use millimeters, degrees, seconds and Z up unless my inputs require a conversion. Follow the [Partdown 2 reference](https://pzfreo.github.io/partup/partdown-2/reference/). Keep the project independent of Automatika unless I request integration.
4. Use compatible, permitted equipment assets at their correct scale. Preserve the specified manufacturer and model. Record what was imported, adapted or approximated, with URLs and credits. Never silently swap a robot or alter its link lengths.
5. Use [PartUp](https://github.com/pzfreo/partup) to check the sources and build STEP with `--verify`. Convert the real solids to meshes and preserve their local frames and identities. For a mechanism, use the shared PartUp 0.2.23 loader with named poses in the assembly and timing and cameras in `motion.json`. A STEP assembly represents one position. Write a custom scene only when the project needs additional behavior such as part transfers, weld events or effects.
6. For one part, orbit the part and show critical features. For a mechanism, show the complete stroke and return. For a process, show material entry, all required operations, handoffs and the final product state. Animate motion continuously. Keep each workpiece supported and account for it after a seek or reset. Test the most constrained approach and the event boundaries.
7. Deliver a self-contained Three.js HTML viewer with play, pause, reset, seek, speed, orbit, zoom, camera presets, current operation, useful measurements or counts and access to the CAD source. Render from the same state function used by the viewer. Default to a 1920 × 1080, 30 fps H.264 MP4 with a wide shot, process detail, critical contact and finished state. For a long process, compress waiting or repetitions in the highlights and preserve the original cycle in the player. Produce a continuous MP4 as well for short cycles or when requested.
8. Return direct links to the HTML, video files, project prompt and a source ZIP with `.part`, `.asm` where applicable, STEP, animation code, asset records, build and recording commands, and checks. Rebuild from a clean copy. Confirm the viewer works offline, check the start, contact and end of the actual movie, and report what passed, what was assumed and what remains untested. Never report a build, video or check you could not actually run.

For an example of a mechanism, see the swing clamp. For workpiece handling and physical joins, see the floor-pan welding cell. If you have the accompanying skill, read `SKILL.md` and use `references/run.md` to copy a starter into a fresh project. A text-only model should return complete proposed source files and runnable commands with a clear list of unexecuted steps.
