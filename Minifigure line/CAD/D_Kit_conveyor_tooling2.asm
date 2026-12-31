partdown 2
assembly "D Kit conveyor tooling2" {
  use reject__16 = part("block_dk.part", w: 4, h: 40, dep: 4)
  joint loc_reject__16 = fixed(world, reject__16.root, same_way: true, offset_a: place(origin: [3372, -637.0, 1621], z: [0.0, 0.0, 1.0], x: [1.0, 0.0, 0.0]))
  use reject__17 = part("block_dk.part", w: 5, h: 40, dep: 4)
  joint loc_reject__17 = fixed(world, reject__17.root, same_way: true, offset_a: place(origin: [3381, -637.0, 1621], z: [0.0, 0.0, 1.0], x: [1.0, 0.0, 0.0]))
  use reject__18 = part("block_dk.part", w: 3, h: 40, dep: 4)
  joint loc_reject__18 = fixed(world, reject__18.root, same_way: true, offset_a: place(origin: [3390, -637.0, 1621], z: [0.0, 0.0, 1.0], x: [1.0, 0.0, 0.0]))
}
