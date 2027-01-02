extends SceneTree

const Navigation = preload("res://navigation.gd")
var failures := 0

func check(ok: bool, label: String) -> void:
	if not ok:
		if failures < 8:
			printerr(label)
		failures += 1

func _initialize() -> void:
	var nav := Navigation.new()
	var dt := 1.0 / 60.0
	for frame in 50:
		nav.advance(dt, 1., 0., false)
	var fast := nav.speed
	nav.advance(dt, 0., 0., false)
	check(nav.speed > 0. and nav.speed < fast, "Release should coast")
	nav.course("xhatch")
	nav.advance(dt, 0., -1., false)
	check(nav.target.is_empty(), "Manual input should cancel autopilot")
	nav.course("exacttarget")
	check(nav.advance(dt, 0., 0., true) == "exacttarget", "Reduced motion should dock immediately")
	check(nav.advance(dt, 0., 0., false).is_empty(), "Docking should not repeat")
	nav.course("xhatch")
	for frame in 30:
		nav.advance(dt, 0., 0., false)
	check(nav.advance(dt, 1., 0., false).is_empty(), "Taking control must not reopen the last story")
	for id: String in Navigation.HARBORS:
		for x in range(-45,46,5):
			for z in range(-30,31,5):
				var origin := Vector2(x,z)
				if origin.distance_to(Vector2(22,0)) < 10 or origin.distance_to(Vector2(-22,0)) < 10:
					continue
				nav = Navigation.new()
				nav.point = origin
				nav.course(id)
				for tick in 1200:
					var arrival := nav.advance(dt,0.,0.,false)
					if arrival != "":
						check(arrival == id, "Wrong harbor")
						break
					for center: Vector2 in Navigation.HARBORS.values():
						if nav.point.distance_to(center) < Navigation.CLEARANCE - .001:
							check(false, "Crossed land from %s" % origin)
							break
				check(nav.moored == id, "Missed %s from %s at %s" % [id,origin,nav.point])
	print("Navigation failures: ",failures)
	quit(1 if failures else 0)
