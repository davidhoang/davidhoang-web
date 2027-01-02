extends Node3D

const Navigation = preload("res://navigation.gd")
var helm := Navigation.new()
var boat := Node3D.new()
var camera := Camera3D.new()
var water := ShaderMaterial.new()
var bridge: JavaScriptObject
var chart := false
var reduced := false
var elapsed := 0.0
var report_at := 0.0
var wake_at := 0.0
var trail := PackedVector2Array()
var look_point := Vector3.ZERO
var camera_heading := 0.0
var last_request := ""
var last_pick := 0
var first_frame := true

func _ready() -> void:
	var field := _noise_texture()
	_daylight(field)
	_ocean(field)
	var land := preload("res://harbors.gd").new()
	add_child(land)
	land.build()
	add_child(boat)
	var hull := preload("res://launch.gd").new()
	boat.add_child(hull)
	hull.build()
	camera.near = 0.16
	camera.far = 460
	add_child(camera)
	camera.current = true
	trail.resize(8)
	trail.fill(helm.point)
	if OS.has_feature("web"):
		bridge = JavaScriptBridge.get_interface("careerSea")

func _noise_texture() -> ImageTexture:
	var rng := RandomNumberGenerator.new()
	rng.seed = 519
	var pixels := PackedByteArray()
	pixels.resize(256*256*4)
	for i in range(0, pixels.size(), 4):
		pixels.encode_u32(i, rng.randi())
	var noise := Image.create_from_data(256,256,false,Image.FORMAT_RGBA8,pixels)
	noise.generate_mipmaps()
	return ImageTexture.create_from_image(noise)

func _daylight(field: ImageTexture) -> void:
	var sky_material := ShaderMaterial.new()
	sky_material.shader = preload("res://horizon.gdshader")
	sky_material.set_shader_parameter("field", field)
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = sky_material
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("d4ecff")
	env.ambient_light_energy = 0.55
	camera.environment = env
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.look_at(Vector3(.55,-1,-.5))
	sun.light_color = Color("fff0d6")
	sun.light_energy = .76
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 75
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS

func _ocean(field: ImageTexture) -> void:
	water.shader = preload("res://ocean.gdshader")
	water.set_shader_parameter("field",field)
	var surface := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(440,440)
	plane.subdivide_width = 280
	plane.subdivide_depth = 280
	surface.mesh = plane
	surface.material_override = water
	surface.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(surface)

func _wave(p: Vector2) -> float:
	return (0.087*sin(p.dot(Vector2(0.74,0.35))-elapsed*1.62)
		+ 0.048*sin(p.dot(Vector2(-0.53,1.1))-elapsed*1.95)
		+ 0.023*sin(p.dot(Vector2(1.68,-0.59))-elapsed*2.52))

func _buoyancy(dt: float) -> void:
	var p := helm.point
	var bow := Vector2(sin(helm.heading), -cos(helm.heading))
	var side := bow.orthogonal() * -0.74
	var front := _wave(p+bow*1.6)
	var rear := _wave(p-bow*1.6)
	var right := _wave(p+side)
	var left := _wave(p-side)
	var height := (front+rear+right+left)*0.25
	var heave := 1.0 if first_frame or reduced else 1.0 - exp(-8.0*dt)
	boat.position = Vector3(p.x,lerpf(boat.position.y,height,heave),p.y)
	var power := clampf(absf(helm.speed)/9.,0.,1.)
	boat.rotation.y = lerp_angle(boat.rotation.y,-helm.heading,1.0 if first_frame or reduced else 1.-exp(-6.*dt))
	boat.rotation.x = lerpf(boat.rotation.x, (front-rear)/3.2+power*.057, heave)
	boat.rotation.z = lerpf(boat.rotation.z, (right-left)/1.48-helm.rudder*power*.15, heave)
	if elapsed >= wake_at:
		for i in range(7,0,-1):
			trail[i] = trail[i-1]
		wake_at = elapsed + .19
	trail[0] = p-bow*1.52
	water.set_shader_parameter("track", trail)
	water.set_shader_parameter("boat", p)
	water.set_shader_parameter("bow", bow)
	water.set_shader_parameter("seconds",elapsed)
	water.set_shader_parameter("power",0.0 if reduced else power)

func _frame_camera(dt: float) -> void:
	var size := get_viewport().get_visible_rect().size
	var ratio := maxf(.34,size.x/size.y)
	var portrait := ratio < .85
	var smooth := 1. if reduced or first_frame else 1.-exp(-4.1*dt)
	var moored := not helm.moored.is_empty() and helm.target.is_empty() and is_zero_approx(helm.speed)
	var angle := helm.heading if not moored else (.35 if helm.moored == "xhatch" else -.35)
	camera_heading = lerp_angle(camera_heading,angle,smooth)
	var direction := Vector3(sin(camera_heading),0,-cos(camera_heading))
	var pos := Vector3(helm.point.x,0,helm.point.y)
	var back := 13.3 if portrait else 10.75
	var eye := pos - direction*back + Vector3.UP*(5.45 if portrait else 4.9)
	var focus := pos + direction*6.0 + Vector3.UP*(1.05 if portrait else 1.6)
	if moored:
		eye = pos - direction*(14.0 if portrait else 12.5) + Vector3.UP*5.4
		focus = pos + Vector3(0,2.65,-5.8)
	if chart or reduced:
		var height := maxf(64.0,(60.0 if portrait else 70.0)/ratio)
		eye = Vector3(0,height,height*.28)
		focus = Vector3.ZERO
	# Make room for the toolbar and thumb controls on short phone screens.
	var fov := 58.0 if portrait else 54.0
	if bridge and bridge.compact and not (chart or reduced):
		fov = 67.0 if portrait else 64.0
	camera.fov = lerpf(camera.fov, fov, smooth)
	# Keep the jetty and launch to the left of the landscape story panel.
	var framing := 0.0
	if bridge and bridge.sidePanel and not (chart or reduced):
		framing = 4.25 * ratio
	camera.h_offset = lerpf(camera.h_offset, framing, smooth)
	camera.position = camera.position.lerp(eye,smooth)
	look_point = look_point.lerp(focus,smooth)
	camera.look_at(look_point)

func _pick(pixel: Vector2) -> void:
	var origin := camera.project_ray_origin(pixel)
	var ray := camera.project_ray_normal(pixel)
	for id: String in Navigation.HARBORS:
		var p: Vector2 = Navigation.HARBORS[id]
		var center := Vector3(p.x,2.5,p.y)
		if ray.dot(center-origin) > 0. and (center-origin).cross(ray).length() < 8.5:
			if bridge:
				bridge.select(id)
			else:
				helm.course(id)
				chart = false
			return

func _unhandled_input(event: InputEvent) -> void:
	if bridge:
		return
	if event.is_action_pressed("ui_accept"):
		chart = not chart
	if event is InputEventMouseButton and event.pressed:
		_pick(event.position)

func _physics_process(dt: float) -> void:
	var throttle := 0.0
	var steer := 0.0
	if bridge:
		reduced = bridge.reduced
		chart = bridge.chart
		var request: String = bridge.target
		if request != last_request:
			last_request = request
			helm.course(request)
		if last_pick != int(bridge.pick):
			last_pick = int(bridge.pick)
			_pick(Vector2(bridge.x,bridge.y)*get_viewport().get_visible_rect().size)
		throttle = bridge.throttle
		steer = bridge.steer
	else:
		throttle = Input.get_axis("ui_down","ui_up")
		steer = Input.get_axis("ui_left","ui_right")
	var arrived := helm.advance(dt,throttle,steer,reduced)
	if bridge and not arrived.is_empty():
		bridge.arrive(arrived)

func _process(dt: float) -> void:
	if not reduced:
		elapsed += dt
	_buoyancy(dt)
	_frame_camera(dt)
	report_at -= dt
	if bridge and report_at <= 0.0:
		bridge.position(helm.point.x,helm.point.y)
		report_at = .12
	if first_frame:
		first_frame = false
		if bridge:
			bridge.ready()
