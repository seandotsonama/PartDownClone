partdown 2
assembly "Floor pan welding cell • Station datums with FP01 at ST10" {
  param spacing: length = 4200 "ST10 to ST20 center distance, estimated mm"
  param width: length = 1140 "Pan width, estimated mm"
  param span: length = 1660 "Overall length, estimated mm"
  param pitch: length = 460 "Crossmember center spacing, estimated mm"
  param height: length = 1060 "Floor to top surface, estimated mm"
  param travel: length = 6000 "Rated rail stroke, mm"
  param drop: length = 245 "Loaded face offset, estimated mm"
  param advance: length = 2940 "Carriage position on track"
  param opening: angle = 84 deg "Clamp angle"
  use st10 = assembly("fixture.asm", width: width, span: span, height: height, opening: opening)
  use st20 = assembly("fixture.asm", width: width, span: span, height: height, opening: opening)
  use floor = assembly("stampings.asm", width: width, span: span, pitch: pitch)
  use r1 = assembly("supply.asm", width: width, span: span, pitch: pitch, travel: travel, advance: advance)
  use outfeed = assembly("inspection.asm", width: width, height: height)
  use r2 = part("plate.part")
  use r3 = part("plate.part")
  use r4 = part("plate.part")
  use r5 = part("plate.part")
  use r6 = part("plate.part")
  use load_tool = assembly("loader.asm", width: width, span: span, pitch: pitch, drop: drop)
  use lift_tool = assembly("transfer.asm", width: width, span: span)
  joint fit_st10 = fixed(world, st10.bed.base, same_way: true, offset_a: place(origin: [-spacing / 2, 0, 100], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_st20 = fixed(world, st20.bed.base, same_way: true, offset_a: place(origin: [spacing / 2, 0, 100], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_floor = fixed(world, floor.pan.base, same_way: true, offset_a: place(origin: [-spacing / 2, 0, height - 6], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r1 = fixed(world, r1.track.base, same_way: true, offset_a: place(origin: [-spacing / 2 - 3230, 2000, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_outfeed = fixed(world, outfeed.left.base, same_way: true, offset_a: place(origin: [-(width / 2 - 165), -3800, height - 142], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r2 = fixed(world, r2.base, same_way: true, offset_a: place(origin: [-spacing / 2 - 1820, -1960, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r3 = fixed(world, r3.base, same_way: true, offset_a: place(origin: [-spacing / 2 + 690, -2170, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r4 = fixed(world, r4.base, same_way: true, offset_a: place(origin: [0, 990, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r5 = fixed(world, r5.base, same_way: true, offset_a: place(origin: [spacing / 2 - 690, -2170, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_r6 = fixed(world, r6.base, same_way: true, offset_a: place(origin: [spacing / 2 + 1820, -1960, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_load_tool = fixed(world, load_tool.rim.base, same_way: true, offset_a: place(origin: [-spacing / 2, 2450, 805 + drop + 30], z: [0, 0, -1], x: [1, 0, 0]))
  joint fit_lift_tool = fixed(world, lift_tool.rim.base, same_way: true, offset_a: place(origin: [0, -500, 2170], z: [0, 0, 1], x: [1, 0, 0]))
}
