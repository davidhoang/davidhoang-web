shader_type sky;

uniform sampler2D field : repeat_enable, filter_linear;

void sky() {
	vec3 d = EYEDIR;
	float height = max(0., d.y);
	vec3 sky_color = mix(vec3(.97,.91,.759),vec3(.56,.83,.95),smoothstep(-.05,.19,height));
	sky_color = mix(sky_color,vec3(.115,.506,.83),smoothstep(.08,.65,height));
	vec2 uv = d.xz/(height+.04);
	float cloud = texture(field,uv*.009).r*.57 + texture(field,uv*.022).g*.26
		+ texture(field,uv*.051).b*.12 + texture(field,uv*.088).a*.05;
	sky_color = mix(sky_color,vec3(1.,.985,.95),smoothstep(.53,.72,cloud)*.85*smoothstep(.025,.14,height));
	// Layered, hazy headlands beyond the navigable water.
	vec2 h = normalize(d.xz+vec2(.0001));
	float far_ridge = .047+.025*sin(h.x*18.+h.y*10.)+.009*sin(h.y*51.)+.0045*sin(h.x*112.);
	far_ridge += .023*texture(field,h*.23).r;
	float near_ridge = .016+.018*sin(h.y*26.-h.x*8.)+.007*sin(h.x*44.+h.y*57.);
	sky_color = mix(sky_color,vec3(.61,.767,.84),1.-smoothstep(far_ridge-.002,far_ridge+.001,d.y));
	sky_color = mix(sky_color,vec3(.39,.65,.739),1.-smoothstep(near_ridge-.001,near_ridge+.002,d.y));
	COLOR = mix(vec3(.69,.858,.917),sky_color,smoothstep(-.015,.031,d.y));
}
