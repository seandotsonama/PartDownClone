partdown 2
assembly "Servo gun • Nominal electrode stack" {
  param stroke: length = 0 "Travel from fully open, mm"
  use body = part("gun_back.part")
  use bottom = part("gun_arm.part")
  use upper = part("gun_arm.part")
  use post = part("shank.part")
  use actuator = part("drive.part")
  use anvil = part("electrode.part")
  use slide = part("electrode.part")
  use rod = part("shank.part", run: 192)
  joint fit_body = fixed(world, body.base, same_way: true)
  joint fit_bottom = fixed(world, bottom.base, same_way: true)
  joint fit_upper = fixed(world, upper.base, same_way: true, offset_a: place(origin: [0, 0, 358], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_post = fixed(world, post.base, same_way: true, offset_a: place(origin: [-551, 0, 62], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_actuator = fixed(world, actuator.base, same_way: true, offset_a: place(origin: [-551, 0, 420], z: [0, 0, 1], x: [1, 0, 0]))
  joint fit_anvil = fixed(body.fixed_tip, anvil.tip, same_way: true)
  joint squeeze = prismatic(body.servo, slide.tip, same_way: true, offset_a: place(origin: [0, 0, 0], z: [0, 0, -1], x: [1, 0, 0]), limit: 0..148.5, at: stroke)
  joint fit_rod = fixed(slide.cap, rod.base, same_way: true, offset_a: place(origin: [0, 0, 0], z: [0, 0, -1], x: [1, 0, 0]))
  pose open = [squeeze: 0]
  pose weld = [squeeze: 139]
}
