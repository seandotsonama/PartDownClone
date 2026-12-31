# Partdown animation work

Use [the shared skill](partdown-animation/SKILL.md) and [current checks](partdown-animation/references/run.md) for every animation and revision, including work on a single project or an older custom viewer.

When a project reveals a physics or pass-through failure that could occur on another machine, include the reusable check in the same change as the project fix. Exercise the failing motion and its corrected version through the shared checker before delivery. For custom renderers, verify equivalent checks on their actual playback geometry. Keep project geometry, cycle times and material settings in the project.

Update the shared instructions, executable checks, regression cases, both prompt copies and `partdown-animation.zip` together. Run the packaged tests from a clean extraction. Compare the ZIP and the installed skill, when present, with the repository files. Report any remaining difference or test that could not run. Identify what will apply to future animations in the pull request.
