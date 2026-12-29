partdown 2
assembly "Swing clamp fixture" {
  param reach: length = 92 in 72..92 "Pivot to pad"
  param swing: angle = 90 deg in 0 deg..90 deg "Swing angle"
  param lift: length = 18 in 0..18 "Lift above workpiece"
  use plate = part("deck.part")
  use guide = part("guide.part")
  use screws = part("screw.part", copies: 4)
  use collar = part("collar.part")
  use blank = part("blank.part")
  use arm = part("arm.part", reach: reach)
  use spindle = part("spindle.part")
  use shoe = part("shoe.part")
  use pad = part("pad.part")
  joint anchor = fixed(world, plate.origin, same_way: true)
  joint bolt_down = fixed(plate.surface, guide.base, same_way: true)
  joint secure = fixed(guide.bolts, screws.mount, same_way: true)
  joint fit = fixed(guide.top, collar.bottom, same_way: true)
  joint locate = fixed(plate.surface, blank.base, same_way: true, offset_a: place(origin: [reach, 0, 0], z: [0, 0, 1]))
  joint clamp = cylindrical(guide.datum, arm.root, same_way: true,
    limit: 0..90 deg, at: swing, limit_z: 0..18, at_z: lift)
  joint drive = fixed(arm.root, spindle.seat, same_way: true)
  joint press = fixed(arm.shoe, shoe.shoulder, same_way: true)
  joint tip = fixed(shoe.bottom, pad.bond, same_way: true)
  pose open = [clamp: 90 deg, clamp.z: 18]
  pose aligned = [clamp: 0 deg, clamp.z: 18]
  pose seated = [clamp: 0 deg, clamp.z: 0]
  check no_collisions()
}
