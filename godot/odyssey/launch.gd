extends "res://miniature.gd"

const WOOD := Color("9f481f")
const CREAM := Color("fff1c8")
const BLUE := Color("082d4c")
const TRIM := Color("fbeacc")
const METAL := Color("a8c8d9")

func _section(t: float, s: float) -> Vector3:
	var beam := (.736 + .19*sin(PI*t))*(1.-pow(t,5.))
	return Vector3(beam*s,.45+.21*pow(t,4.),2.06-4.42*t)

func build() -> void:
	start()
	for i in 44:
		var t := i/44.
		var end := (i+1)/44.
		for s: float in [-1.,1.]:
			var a := _section(t,s)
			var b := _section(end,s)
			var down := Vector3.DOWN
			var inset := Vector3(-s*.14,-.63,0)
			quad(a,b,b+down*.072,a+down*.072,WOOD)
			quad(a+down*.072,b+down*.072,b+down*.104,a+down*.104,METAL)
			quad(a+down*.104,b+down*.104,b+down*.30,a+down*.30,CREAM)
			quad(a+down*.30,b+down*.30,b+inset,a+inset,BLUE)
			quad(a+inset,b+inset,Vector3(0,-.52,b.z),Vector3(0,-.52,a.z),BLUE)
			post(a,b,.018,.018,METAL,6)
			for j in 8:
				var inner := j/8.
				var outer := (j+1)/8.
				var edge := outer-.012
				var tint := WOOD.lightened(.045*(j%3))
				if j==7: tint = WOOD.darkened(.21)
				quad(_section(t,inner*s),_section(end,inner*s),_section(end,edge*s),_section(t,edge*s),tint)
				quad(_section(t,edge*s),_section(end,edge*s),_section(end,outer*s),_section(t,outer*s),TRIM)
	box(Vector3(0,.126,2.04), Vector3(1.46,.645,.051),WOOD)
	box(Vector3(0,.022,2.071), Vector3(1.46,.16,.051),BLUE)
	box(Vector3(0,.49,.1),Vector3(1.42,.086,1.71),WOOD.darkened(.56))
	for s: float in [-1.,1.]:
		box(Vector3(s*.715,.526,.095),Vector3(.105,.124,1.79),CREAM)
		for z in [.82,.065]:
			box(Vector3(s*.325,.54,z-.18),Vector3(.59,.14,.47),Color("51b4b1"))
			box(Vector3(s*.325,.648,z),Vector3(.62,.354,.128),Color("3da5a4"),Vector3(.18,0,0))
			for j in 5:
				box(Vector3(s*(.093+.113*j),.657,z+.068),Vector3(.017,.267,.019),Color("227f89"),Vector3(.18,0,0))
			post(Vector3(s*.013,.825,z+.026),Vector3(s*.642,.825,z+.026),.032,.032,CREAM)
		var a := Vector3(0,.53,-.94)
		var b := Vector3(s*.725,.53,-.612)
		var up := Vector3(0,.426,.12)
		quad(a,b,b+up,a+up,Color("69aac0"))
		post(a,b,.022,.022,CREAM)
		post(a+up,b+up,.026,.026,METAL)
		post(b,b+up,.026,.026,METAL)
		post(b+up,b+Vector3.BACK*.44,.028,.028,METAL)
		for z in [1.84,-1.22]:
			box(Vector3(s*.61,.506,z),Vector3(.048,.038,.226),METAL)
	post(Vector3(0,.53,-.94),Vector3(0,.96,-.82),.024,.024,METAL)
	for j in 16:
		var center := Vector3(.36,.726,-.427)
		var a := Vector3.RIGHT.rotated(Vector3.FORWARD,j*TAU/16)*.131
		post(center+a,center+a.rotated(Vector3.FORWARD,TAU/16),.014,.014,BLUE,6)
		if j%5==0: post(center,center+a,.009,.009,METAL,6)
	box(Vector3(0,.159,2.173),Vector3(.92,.063,.223),WOOD)
	post(Vector3(0,.45,1.92),Vector3(0,1.03,2.03),.022,.022,TRIM)
	face(Vector3(0,1.03,2.03),Vector3(0,.804,1.989),Vector3(-.34,.85,2.38),Color("ed3723"))
	finish(.33)
