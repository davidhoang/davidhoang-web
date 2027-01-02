shader_type spatial;
render_mode unshaded, cull_disabled, world_vertex_coords;

uniform sampler2D field : repeat_enable, filter_linear_mipmap;
uniform float seconds;
uniform vec2 boat;
uniform vec2 bow;
uniform float power;
uniform vec2 track[8];
varying vec3 sea;
varying vec2 slope;

// The four buoyancy samples in voyage.gd use these same wave components.
void vertex() {
	vec2 p = VERTEX.xz;
	vec2 swell = vec2(.74,.35);
	vec2 crosswave = vec2(-.53,1.1);
	vec2 wavelet = vec2(1.68,-.59);
	vec3 phase = vec3(dot(p,swell),dot(p,crosswave),dot(p,wavelet)) - seconds*vec3(1.62,1.95,2.52);
	vec3 heights = vec3(.087,.048,.023);
	VERTEX.y = dot(heights, sin(phase));
	vec3 gradients = heights*cos(phase);
	slope = gradients.x*swell + gradients.y*crosswave + gradients.z*wavelet;
	sea = VERTEX;
}

void fragment() {
	vec2 p = sea.xz;
	vec3 to_eye = CAMERA_POSITION_WORLD-sea;
	float distance_to_eye = length(to_eye);
	vec3 eye = to_eye/distance_to_eye;
	vec2 drift = seconds * vec2(0.45,0.13);
	vec2 a = texture(field,(p*vec2(1.5,2.9)-drift*2.2)/256.0).rg-0.5;
	vec2 b = texture(field,(p*vec2(4.3,8.8)+drift*3.1+a)/256.0).ba-0.5;
	vec2 c = texture(field,(p*vec2(13.,24.)-drift*6.4+b)/256.0).rg-0.5;
	vec2 chop = a*0.155+b*0.102+c*0.065;
	vec3 normal = normalize(vec3(chop.x-slope.x,1.,chop.y-slope.y));
	float cos_view = clamp(dot(normal,eye),0.,1.);
	vec3 mirror = reflect(-eye,normal);
	float glitter = pow(max(0.,dot(mirror,normalize(vec3(-.55,.5,.55)))),90.);
	float glint = smoothstep(.135,.19,abs(chop.x+chop.y));
	vec2 coast = vec2(abs(p.x) - 22.,p.y);
	float shore = length(coast)+a.x*.45+b.y*.27;
	float reef = texture(field,p/1200.).r;
	float shallows = 1.-smoothstep(6.2,17.+reef*5.,shore);
	float sand = 1.-smoothstep(6.8,9.5,shore);
	vec3 water = mix(vec3(.022,.282,.432), vec3(.012,.545,.65),reef);
	water = mix(water,vec3(.036,.804,.769),shallows);
	water = mix(water,vec3(.69,.925,.78),sand);
	water += (.15*a.x+.08*b.y+.04*c.x) * vec3(.6,1.,1.);
	vec3 reflected = mix(vec3(.72,.894,.98), vec3(.2,.57,.8),clamp(mirror.y,0.,1.));
	// Distort a soft reflection of the two headlands.
	vec2 island_vec = vec2(sign(p.x)*coast.x,coast.y);
	vec2 view_dir = normalize(eye.xz+vec2(.0001));
	float ahead = dot(island_vec,view_dir);
	float across = abs(dot(island_vec,vec2(view_dir.y,-view_dir.x))+chop.x*21.);
	float trees = smoothstep(0.,4.,ahead)*(1.-smoothstep(8.,20.,ahead))*(1.-smoothstep(3.,8.,across));
	reflected = mix(reflected,vec3(.07,.33,.31),trees);
	water = mix(water,reflected,.13+.84*pow(1.-cos_view,3.));
	water *= 1.-trees*.19;
	water += (glitter*.88+glint*.7) * vec3(1.,.99,.89);
	float breaker = abs(shore-7.75-0.4*sin(seconds*1.6+coast.x)-a.y*.7);
	float foam = (1.-smoothstep(.04,.5,breaker)) * (.6+b.x);
	vec2 relative = p-boat;
	float alongside = dot(relative,vec2(-bow.y,bow.x));
	float fore = dot(relative,bow);
	float shadow = length(vec2(alongside,fore*.44));
	water *= .51+.49*smoothstep(.58,1.58,shadow);
	if (dot(relative,relative)<420.) {
		float froth = clamp(.65+b.x*.68+c.y*.53,0.,1.);
		float wake = (1.-smoothstep(.04,.32,abs(shadow-.89+b.y*.2))) * (1.-smoothstep(.3,2.,fore));
		for (int i=0;i<7;i++) {
			vec2 segment = track[i+1]-track[i];
			vec2 from_stern = p-track[i];
			float t = clamp(dot(from_stern,segment)/max(.001,dot(segment,segment)),0.,1.);
			float age = (float(i)+t)/7.;
			float spread = .59+age*3.5;
			float dst = length(from_stern-segment*t)+b.x*.32;
			float trail = 1.-smoothstep(.04,.45+age*.78,abs(dst-spread));
			trail += (1.-smoothstep(0.,spread,dst))*(1.-age)*.81;
			wake = max(wake,trail*(1.-age)*smoothstep(.03,.35,length(segment)));
		}
		foam += power * wake * froth * 1.45;
	}
	water = mix(water,vec3(.95,1.,.985),clamp(foam,0.,1.));
	// The chart looks down from high above the water. Fade only into the horizon.
	float chart = smoothstep(22.,55.,CAMERA_POSITION_WORLD.y);
	float dash = length(vec2(mod(p.x+1.,2.)-1.,p.y-11.65));
	float lane = (1.-smoothstep(.16,.26,dash))*(1.-smoothstep(20.,22.,abs(p.x)));
	water = mix(water,vec3(.97,.96,.86),chart*lane*.86);
	ALBEDO = mix(water,vec3(.69,.858,.917),smoothstep(38.,155.,distance_to_eye)*(1.-chart));
}
