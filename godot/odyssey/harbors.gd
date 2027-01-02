extends "res://miniature.gd"

const SUN := Color("f6ead2")
const TILE := Color("de582e")
const INK := Color("224553")
const WOOD := Color("a0623c")
const TEAL := Color("177f78")
var rng := RandomNumberGenerator.new()

func build() -> void:
	for side in [-1,1]:
		start()
		rng.seed = 1723 + side
		offset.x = 22.*side
		_shore(side)
		_pier()
		if side < 0:
			_beacon(Vector3(-1.5,2.5,-.5))
			_villa(Vector3(1.9,1.8,1.5),2.6,1.95,SUN,TILE)
			_villa(Vector3(3.6,1.6,-.6),1.9,2.5,Color("eeb15e"),TILE)
			_villa(Vector3(-3.6,1.37,2.4),1.7,1.4,SUN,TEAL)
		else:
			for i in 3:
				_villa(Vector3(-2.3+i*2.28,2,-.2),2.24,2.5+(i%2)*.7,Color("f1ae61") if i!=1 else SUN,TEAL,true)
			_villa(Vector3(2.8,1.55,2.7),2.15,1.8,SUN,TILE)
			_crane(Vector3(-3.,1.5,3.4))
		for i in 12:
			var z := 6.65-i*.32
			var h := 2.58-pow(z/7.86,1.8)*2.91
			box(Vector3(0,h-.032,z),Vector3(1.25,.28,.35),SUN.darkened(.08))
		for i in 84:
			var a := i*2.4
			var r := rng.randf_range(4.4,6.68)
			var p := Vector3(cos(a)*r,0,sin(a)*r)
			if p.z>0 and absf(p.x)<1.5: continue
			p.y = .26+(7.-r)*.53
			if i%5==0 or (i%3==0 and p.z<0.):
				_tree(p,.75+rng.randf()*.56,i%2==0)
			else:
				oval(p,Vector3(.62,.62,.54)*rng.randf_range(.52,1.37),Color("326d39").lerp(Color("aec548"),rng.randf()),7,4)
		finish()

func _shore(side: int) -> void:
	var old := PackedVector3Array()
	for j in 13:
		var ring := PackedVector3Array()
		for i in 81:
			var a := TAU*i/80
			var r := (7.86+.38*cos(a*4+side)+.21*sin(a*9))*float(j)/12.
			var h := 2.58 - pow(float(j)/12.,1.8)*2.91+.09*sin(a*6)*j/12.
			ring.push_back(Vector3(sin(a)*r,h,cos(a)*r))
			if i==0 or j==0: continue
			var tint := Color("85ae43").lerp(Color("b2c95e"),rng.randf())
			if j>=10:
				tint = Color("f1c583").lerp(Color("ffdd9d"),rng.randf())
			quad(old[i-1],ring[i-1],ring[i],old[i],tint)
		old = ring
	for i in 54:
		var a := rng.randf()*TAU
		if sin(a)>.6 or sin(a*4)<-.35: continue
		var r := rng.randf_range(6.4,8.1)
		var p := Vector3(r*cos(a),.06,r*sin(a))
		oval(p,Vector3(1.12,.72,.88)*rng.randf_range(.36,1.53),Color("997e67").lerp(Color("f0c899"),rng.randf()),7,4)

func _pier() -> void:
	for i in 17:
		box(Vector3(0,.396,6.61+i*.205),Vector3(1.61,.09,.194),WOOD.lightened(rng.randf()*.3))
	for s in [-1.,1.]:
		for i in 4:
			var p := Vector3(s*.7,-.4,6.86+i)
			post(p,p+Vector3.UP*1.1,.082,.082,WOOD.darkened(.23))
			post(p+Vector3.UP*1.02,p+Vector3.UP*1.11,.086,.086,SUN)

func _villa(p: Vector3,w: float,h: float,wall: Color,roof: Color,studio := false) -> void:
	var z := 1.27 if studio else .92
	box(p+Vector3.UP*(h*.5-.35),Vector3(w,h+.7,z*2),wall)
	for side in [-1.,1.]:
		var center := p+Vector3(0,h,side*z)
		face(center+Vector3.LEFT*w*.5,center+Vector3.RIGHT*w*.5,center+Vector3.UP*.48,wall)
		box(p+Vector3(side*w*.25,h+.24,0),Vector3(w*.56+.13,.11,z*2+.26),roof,Vector3(0,0,-side*atan(.96/w)))
		for j in 2:
			var window := p+Vector3(side*w*.27,h*.3+j*h*.43,z+.025)
			box(window,Vector3(w*.28,h*.28,.08),INK)
			box(window,Vector3(w*.24,h*.245,.09),Color("569097"))
			box(window,Vector3(.032,h*.25,.1),SUN)
			box(window-Vector3.UP*(h*.14),Vector3(w*.33,.06,.15),SUN)
			box(p+Vector3(side*(w*.5+.015),h*.6,(j-.5)*z),Vector3(.08,.67,.48),INK)
	if not studio:
		box(p+Vector3(-w*.25,h+.38,-.46),Vector3(.28,.81,.26),wall)
		box(p+Vector3(-w*.25,h+.8,-.46),Vector3(.33,.1,.32),TILE)

func _beacon(p: Vector3) -> void:
	for i in 5:
		post(p+Vector3.UP*i,p+Vector3.UP*(i+1),1.16-i*.103,1.16-(i+1)*.103,TILE if i%2 else SUN,24)
	post(p+Vector3.UP*5,p+Vector3.UP*5.25,.86,1.05,INK,24)
	post(p+Vector3.UP*5.25,p+Vector3.UP*6.34,.59,.59,Color("fac44f"),16)
	for i in 12:
		var d := Vector3.RIGHT.rotated(Vector3.UP,TAU*i/12)
		post(p+d*.61+Vector3.UP*5.25,p+d*.61+Vector3.UP*6.34,.036,.036,INK)
		post(p+d*.98+Vector3.UP*5.25,p+d*.98+Vector3.UP*5.72,.022,.022,INK)
		var a := p+d*.98+Vector3.UP*5.72
		post(a,p+d.rotated(Vector3.UP,TAU/12)*.98+Vector3.UP*5.72,.024,.024,INK)
	post(p+Vector3.UP*6.31,p+Vector3.UP*6.44,.83,.83,INK,24)
	post(p+Vector3.UP*6.44,p+Vector3.UP*7.1,.82,.055,TILE,24)
	post(p+Vector3.UP*7,p+Vector3.UP*7.6,.042,.028,INK)
	for i in 4:
		box(p+Vector3(0,.7+i*1.15,1.1-i*.12),Vector3(.26,.46,.082),INK)
	face(p+Vector3.UP*7.6,p+Vector3.UP*7.25,p+Vector3(.91,7.33,.22),TILE)

func _tree(p: Vector3,k: float,pine: bool) -> void:
	post(p-Vector3.UP*.6,p+Vector3.UP*1.94*k,.13,.08,WOOD)
	if pine:
		oval(p+Vector3.UP*1.63*k,Vector3(.41,1.83,.42)*k,Color("21634a"))
	else:
		for j in 6:
			var d := Vector3.RIGHT.rotated(Vector3.UP,TAU*j/6)
			oval(p+(Vector3.UP*rng.randf_range(1.63,2.16)+d*.53)*k,Vector3(.74,.58,.78)*k,Color("19704c").lerp(Color("77a738"),rng.randf()),8,5)

func _crane(p: Vector3) -> void:
	var boom := p+Vector3(1.7,4.8,1.74)
	post(p,p+Vector3.UP*5.0,.19,.118,WOOD)
	post(p+Vector3.UP*3.54,boom,.15,.093,WOOD)
	post(p+Vector3.UP*5,boom,.038,.038,INK)
	post(boom,boom-Vector3.UP*2.,.032,.032,INK)
	box(boom-Vector3.UP*2.1,Vector3(.4,.36,.42),TILE)
