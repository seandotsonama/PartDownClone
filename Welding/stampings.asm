partdown 2
assembly "FP01 floor and three individually located members" {
  param width: length = 1140 "Pan width, estimated mm"
  param span: length = 1660 "Overall length, estimated mm"
  param pitch: length = 460 "Crossmember center spacing, estimated mm"
  use pan = part("floor_pan.part", width: width, span: span, pitch: pitch)
  use xm01 = part("crossmember.part", width: width)
  use xm02 = part("crossmember.part", width: width)
  use xm03 = part("crossmember.part", width: width)
  joint fit_pan = fixed(world, pan.base, same_way: true)
  joint fit_xm01 = fixed(pan.datum, xm01.base, same_way: true, offset_a: place(origin: [0, pitch, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_xm02 = fixed(pan.datum, xm02.base, same_way: true, offset_a: place(origin: [0, 0, 0], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_xm03 = fixed(pan.datum, xm03.base, same_way: true, offset_a: place(origin: [0, -pitch, 0], z: [0, 0, 1], x: [1, 0, 0]))
  check no_collisions()
}
