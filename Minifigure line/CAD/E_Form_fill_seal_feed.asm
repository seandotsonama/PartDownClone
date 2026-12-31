partdown 2
assembly "E Form fill seal feed" {
  use glass__1 = part("block_clear.part", w: 633, h: 971, dep: 7)
  joint loc_glass__1 = fixed(world, glass__1.root, same_way: true, offset_a: place(origin: [3941, -386, 1113], z: [0.0, 0.0, 1.0], x: [1.0, 0.0, 0.0]))
  use glass__2 = part("block_clear.part", w: 633, h: 971, dep: 7)
  joint loc_glass__2 = fixed(world, glass__2.root, same_way: true, offset_a: place(origin: [3941, 386, 1113], z: [0.0, 0.0, 1.0], x: [1.0, 0.0, 0.0]))
}
