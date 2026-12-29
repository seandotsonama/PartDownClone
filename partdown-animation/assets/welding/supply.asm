partdown 2
assembly "R1 carriage, storage racks and rotary kit table" {
  param width: length = 1140 "Pan width, estimated mm"
  param span: length = 1660 "Overall length, estimated mm"
  param pitch: length = 460 "Crossmember center spacing, estimated mm"
  param travel: length = 6000 "Rated rail stroke, mm"
  param advance: length = 2940 "R1 axis position"
  param side: angle = 0 deg "Kit index"
  use track = part("bed.part", travel: travel)
  use slide = part("carriage.part")
  use rack1 = part("rack.part", width: width, span: span)
  use rack2 = part("rack.part", width: width, span: span)
  use hub = part("turn_base.part")
  use kit = part("table.part", width: width, pitch: pitch)
  joint fit_track = fixed(world, track.base, same_way: true)
  joint rail = prismatic(track.guide, slide.guide, same_way: true, at: advance, limit: 0..travel)
  joint fit_rack1 = fixed(world, rack1.base, same_way: true, offset_a: place(origin: [3230, 2875, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_rack2 = fixed(world, rack2.base, same_way: true, offset_a: place(origin: [3230 + width + 510, 2875, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_hub = fixed(world, hub.base, same_way: true, offset_a: place(origin: [3230, 450, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint indexer = revolute(hub.axis, kit.base, same_way: true, at: side, limit: 0 deg..180 deg)
  pose pickup = [rail: 4725, indexer: 0 deg]
  pose kit_b = [rail: 2940, indexer: 0 deg]
  pose unload = [rail: 490, indexer: 0 deg]
}
