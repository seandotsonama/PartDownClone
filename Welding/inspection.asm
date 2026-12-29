partdown 2
assembly "Inspection conveyor and twin black belts" {
  param width: length = 1140 "Pan width, estimated mm"
  param height: length = 1060 "Floor to top surface, estimated mm"
  use left = part("conveyor.part")
  use right = part("conveyor.part")
  use bridge = part("portal.part")
  joint fit_left = fixed(world, left.base, same_way: true, offset_a: place(origin: [-(width / 2 - 165), -3800, height - 142], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_right = fixed(world, right.base, same_way: true, offset_a: place(origin: [(width / 2 - 165), -3800, height - 142], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_bridge = fixed(world, bridge.base, same_way: true, offset_a: place(origin: [0, -3340, height + 820], z: [0, 0, 1], x: [1, 0, 0]))
}
