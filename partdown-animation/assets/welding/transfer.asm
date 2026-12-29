partdown 2
assembly "R4 • Four corner transfer frame" {
  param width: length = 1140 "Pan width, estimated mm"
  param span: length = 1660 "Overall length, estimated mm"
  use rim = part("r4_frame.part", width: width, span: span)
  use beam = part("bar.part", width: width + 152)
  use contact00 = part("bellows.part", drop: 235)
  use contact01 = part("bellows.part", drop: 235)
  use contact10 = part("bellows.part", drop: 235)
  use contact11 = part("bellows.part", drop: 235)
  joint fit_rim = fixed(world, rim.base, same_way: true)
  joint fit_beam = fixed(rim.base, beam.base, same_way: true, offset_a: place(origin: [0, 0, 68], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_contact00 = fixed(rim.base, contact00.base, same_way: true, offset_a: place(origin: [-(width / 2 - 116), -(span / 2 - 193), -210], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_contact01 = fixed(rim.base, contact01.base, same_way: true, offset_a: place(origin: [-(width / 2 - 116), (span / 2 - 193), -210], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_contact10 = fixed(rim.base, contact10.base, same_way: true, offset_a: place(origin: [(width / 2 - 116), -(span / 2 - 193), -210], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_contact11 = fixed(rim.base, contact11.base, same_way: true, offset_a: place(origin: [(width / 2 - 116), (span / 2 - 193), -210], z: [0, 0, 1], x: [1, 0, 0]))
}
