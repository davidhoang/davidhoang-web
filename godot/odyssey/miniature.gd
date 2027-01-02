extends Node3D

# Flat faces share one draw call for the entire model.
var mesh_data := SurfaceTool.new()
var offset := Vector3.ZERO

func start() -> void:
	mesh_data.begin(Mesh.PRIMITIVE_TRIANGLES)

func finish(reflect := 0.72) -> void:
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.roughness = reflect
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	var model := MeshInstance3D.new()
	model.mesh = mesh_data.commit()
	model.material_override = material
	add_child(model)

func face(a: Vector3,b: Vector3,c: Vector3,tint: Color) -> void:
	mesh_data.set_color(tint)
	mesh_data.set_normal((b-a).cross(c-a).normalized())
	mesh_data.add_vertex(offset+a)
	mesh_data.add_vertex(offset+c)
	mesh_data.add_vertex(offset+b)

func quad(a: Vector3,b: Vector3,c: Vector3,d: Vector3,tint: Color) -> void:
	face(a,b,c,tint)
	face(a,c,d,tint)

func box(p: Vector3, size: Vector3, tint: Color, angles := Vector3.ZERO) -> void:
	var axes := Basis.from_euler(angles)
	var x := axes.x*size.x*.5
	var y := axes.y*size.y*.5
	var z := axes.z*size.z*.5
	quad(p-x-y+z,p+x-y+z,p+x+y+z,p-x+y+z,tint)
	quad(p+x-y-z,p-x-y-z,p-x+y-z,p+x+y-z,tint)
	quad(p-x+y+z,p+x+y+z,p+x+y-z,p-x+y-z,tint)
	quad(p-x-y-z,p+x-y-z,p+x-y+z,p-x-y+z,tint)
	quad(p+x-y+z,p+x-y-z,p+x+y-z,p+x+y+z,tint)
	quad(p-x-y-z,p-x-y+z,p-x+y+z,p-x+y-z,tint)

func post(a: Vector3,b: Vector3,r: float,top: float,tint: Color,sides := 9) -> void:
	var axis := (b-a).normalized()
	var right := axis.cross(Vector3.FORWARD if absf(axis.z)<.9 else Vector3.RIGHT).normalized()
	for i in sides:
		var u := right.rotated(axis,TAU*i/sides)
		var v := right.rotated(axis,TAU*(i+1)/sides)
		quad(a+u*r,a+v*r,b+v*top,b+u*top,tint)
		face(b,b+u*top,b+v*top,tint)

func oval(p: Vector3, size: Vector3,tint: Color,sides := 8,rows := 6) -> void:
	for j in rows:
		var lo := PI*j/rows-PI*.5
		var hi := PI*(j+1)/rows-PI*.5
		for i in sides:
			var u := Vector3.RIGHT.rotated(Vector3.UP,TAU*i/sides)
			var v := Vector3.RIGHT.rotated(Vector3.UP,TAU*(i+1)/sides)
			quad(p+size*(u*cos(lo)+Vector3.UP*sin(lo)),p+size*(v*cos(lo)+Vector3.UP*sin(lo)),
				p+size*(v*cos(hi)+Vector3.UP*sin(hi)),p+size*(u*cos(hi)+Vector3.UP*sin(hi)),tint)
