extends RefCounted

# Positions use the horizontal x,z plane. Heading zero faces north (-z).
const HARBORS := {"exacttarget": Vector2(-22, 0), "xhatch": Vector2(22, 0)}
const BERTH := Vector2(0, 11.65)
const CLEARANCE := 10.0
const BOUNDS := Vector2(48, 34)
var point := Vector2(-14, 21)
var heading := -0.43
var speed := 0.0
var rudder := 0.0
var target := ""
var moored := ""
var waypoints: Array[Vector2] = []

func course(id: String) -> void:
	target = id
	waypoints.clear()
	if target.is_empty():
		return
	# Keep the departure dock latched until clear of it. An early manual
	# override must not immediately reopen the story we just closed.
	var berth: Vector2 = HARBORS[id] + BERTH
	# If the launch is on the far shore, follow the outside of the headland.
	# Clear the closest island first, then recheck the remaining leg.
	var departure := point
	var centers := HARBORS.values()
	centers.sort_custom(func(a: Vector2, b: Vector2): return point.distance_squared_to(a) < point.distance_squared_to(b))
	for center: Vector2 in centers:
		if Geometry2D.get_closest_point_to_segment(center, departure, berth).distance_to(center) >= 10.8:
			continue
		var side := signf(departure.x - center.x)
		if absf(departure.x - center.x) < 0.01:
			side = 1.0 if center.x < 0.0 else -1.0
		var angle := atan2(absf(departure.x - center.x), departure.y - center.y)
		while angle > PI * 0.25:
			angle -= PI * 0.22
			departure = center + Vector2(side * sin(angle), cos(angle)) * 14.0
			waypoints.append(departure)
		departure = center + Vector2(0, 14)
		waypoints.append(departure)
	waypoints.append(berth)

func _tie_up(id: String) -> String:
	point = HARBORS[id] + BERTH
	heading = PI * 0.5 if id == "exacttarget" else -PI * 0.5
	speed = 0.0
	rudder = 0.0
	moored = id
	course("")
	return id

func advance(dt: float, throttle: float, steer: float, instant: bool) -> String:
	var manual := throttle != 0.0 or steer != 0.0
	if manual:
		course("")
	if not target.is_empty():
		var offset := waypoints[0] - point
		if instant or (waypoints.size() == 1 and offset.length() < 0.48):
			return _tie_up(target)
		if offset.length() < 1.15 and waypoints.size() > 1:
			waypoints.pop_front()
			offset = waypoints[0] - point
		var desired := atan2(offset.x, -offset.y)
		heading = rotate_toward(heading, desired, dt * 2.0)
		var alignment := maxf(0.0, cos(heading - desired))
		var cruise := minf(10.0, sqrt(offset.length() * 12.0))
		speed = move_toward(speed, cruise * alignment, dt * 6.8)
		# Set the vessel back on course after a sharp manual-to-auto change.
		speed = minf(speed, 10.0 * alignment)
		rudder = sin(desired - heading)
	else:
		# Propulsive force, a linear drag term at low speed and water resistance.
		var thrust := throttle * (6.6 if throttle > 0 else 3.8)
		speed += (thrust - speed * (0.24 + absf(speed) * 0.042)) * dt
		if throttle == 0.0:
			speed = move_toward(speed, 0.0, dt * 0.48)
		rudder = lerpf(rudder, steer, 1.0 - exp(-6.0 * dt))
		heading += rudder * (0.8 + 0.11 * absf(speed)) * (-1.0 if speed < -0.1 else 1.0) * dt

	point += Vector2(sin(heading), -cos(heading)) * speed * dt
	var next := point.clamp(-BOUNDS, BOUNDS)
	for id: String in HARBORS:
		var center: Vector2 = HARBORS[id]
		var delta := next - center
		if delta.length() < CLEARANCE:
			next = center + delta.normalized() * CLEARANCE
		# Keep the bow clear of the wooden jetty, even when approaching head-on.
		if absf(delta.x) < 2.35 and next.y > 8.0:
			next.y = maxf(next.y, 11.55)
		if moored == id and next.distance_to(center + BERTH) > 3.7:
			moored = ""
		if target.is_empty() and moored != id and next.distance_to(center + BERTH) < 2.0:
			return _tie_up(id)
	if point != next:
		speed *= 0.85
	point = next
	return ""
