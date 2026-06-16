export const vertexShader = /* glsl */`
  precision mediump float;
  uniform float uTime;
  uniform float uMorphFactor;
  uniform float uClickPulse;
  uniform vec3 uClickPoint;
  uniform float uDragStretch;
  uniform vec3 uDragDir;
  uniform float uLongPress;
  uniform float uZoomLevel;
  uniform float uPersonality;
  uniform float uGlitch;
  uniform vec2 uPointer;

  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;
  varying float vDistortion;
  varying float vGlow;

  // Noise functions
  vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
  vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
  vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.7928429-.8537347*r;}

  float snoise(vec3 v){
    const vec2 C=vec2(1./6.,1./3.);
    const vec4 D=vec4(0.,.5,1.,2.);
    vec3 i=floor(v+dot(v,C.yyy));
    vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz);
    vec3 l=1.-g;
    vec3 i1=min(g.xyz,l.zxy);
    vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;
    vec3 x2=x0-i2+C.yyy;
    vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=permute(permute(permute(
      i.z+vec4(0.,i1.z,i2.z,1.))
      +i.y+vec4(0.,i1.y,i2.y,1.))
      +i.x+vec4(0.,i1.x,i2.x,1.));
    float n_=.142857142857;
    vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z);
    vec4 y_=floor(j-7.*x_);
    vec4 x=x_*ns.x+ns.yyyy;
    vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy);
    vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.+1.;
    vec4 s1=floor(b1)*2.+1.;
    vec4 sh=-step(h,vec4(0.));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
    vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x);
    vec3 p1=vec3(a0.zw,h.y);
    vec3 p2=vec3(a1.xy,h.z);
    vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
    vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);
    m=m*m;
    return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }

  void main(){
    vec3 pos = position;
    float t = uTime;

    // Base organic breathing
    float breathe = sin(t * 0.8 + pos.y * 2.0) * 0.04 + sin(t * 1.3 + pos.x * 1.5) * 0.03;
    
    // Multi-layer noise morph
    float n1 = snoise(pos * 1.2 + vec3(t * 0.3, t * 0.2, t * 0.15));
    float n2 = snoise(pos * 2.8 + vec3(-t * 0.5, t * 0.4, -t * 0.25)) * 0.5;
    float n3 = snoise(pos * 5.5 + vec3(t * 0.7, -t * 0.6, t * 0.5)) * 0.25;
    float noiseVal = (n1 + n2 + n3) * uMorphFactor;

    // Click pulse ripple — emanates from click point
    float clickDist = distance(pos, uClickPoint);
    float ripple = sin(clickDist * 8.0 - t * 12.0) * exp(-clickDist * 2.5) * uClickPulse;
    float splashSpike = pow(max(0.0, 1.0 - clickDist * 3.0), 4.0) * uClickPulse * 0.6;

    // Drag stretch along drag direction
    float dragDot = dot(normalize(pos), normalize(uDragDir + vec3(0.001)));
    float dragEffect = dragDot * uDragStretch * 0.5;
    // Elastic overshoot with slight snap
    float snapPhase = sin(t * 15.0) * exp(-t * 0.1) * uDragStretch * 0.1;

    // Long press gravity + intelligence pulse
    float lpPulse = sin(t * 6.0 + pos.y * 4.0) * uLongPress * 0.15;
    float lpSink = -uLongPress * 0.3 * (1.0 - pos.y * 0.5);
    // Heartbeat
    float heartbeat = pow(abs(sin(t * 2.0)), 8.0) * uLongPress * 0.2;

    // Zoom dimensional instability
    float zoomDistort = snoise(pos * (3.0 + uZoomLevel * 4.0) + vec3(t * 0.1)) * uZoomLevel * 0.4;
    // Collapse/explode at extreme zoom
    float zoomScale = 1.0 + uZoomLevel * 0.3 * sin(t * 3.0);

    // Personality glitch
    float glitchOffset = step(0.97, fract(sin(t * 7.3 + pos.x * 23.1) * 4375.5)) * uGlitch * 0.3;

    // Pre-response illusion — tiny anticipation micro-movement
    float anticipate = snoise(pos * 2.0 + vec3(t * 2.0)) * 0.015 * uPersonality;

    // Combine all deformations
    vec3 displaced = pos;
    displaced += normal * (noiseVal * 0.3 + breathe + ripple + splashSpike + lpPulse + heartbeat + zoomDistort * 0.5 + anticipate);
    displaced += uDragDir * (dragEffect + snapPhase);
    displaced.y += lpSink;
    displaced *= zoomScale;
    displaced += vec3(glitchOffset, glitchOffset * 0.5, 0.0);

    vNormal = normalMatrix * normal;
    vPosition = position;
    vWorldPos = displaced;
    vDistortion = abs(noiseVal) + abs(ripple) + uLongPress * 0.5;
    vGlow = heartbeat + abs(noiseVal) * 2.0 + uClickPulse * 0.5;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

export const fragmentShader = /* glsl */`
  precision mediump float;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uLongPress;
  uniform float uClickPulse;
  uniform float uZoomLevel;
  uniform float uGlitch;
  uniform float uPersonality;
  uniform float uOpacity;

  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;
  varying float vDistortion;
  varying float vGlow;

  void main(){
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    // Fresnel rim glow
    float fresnel = pow(1.0 - max(0.0, dot(normal, viewDir)), 3.5);
    
    // Iridescent color shift based on normal angle + time
    float colorShift = dot(normal, vec3(sin(uTime*0.4), cos(uTime*0.3), sin(uTime*0.5))) * 0.5 + 0.5;
    float colorShift2 = dot(normal, vec3(cos(uTime*0.6), sin(uTime*0.2), cos(uTime*0.7))) * 0.5 + 0.5;

    // Base color blend — living gradient
    vec3 baseColor = mix(uColorA, uColorB, colorShift);
    baseColor = mix(baseColor, uColorC, colorShift2 * 0.4);
    
    // Long press darkens and deepens the entity
    baseColor = mix(baseColor, baseColor * 0.2 + vec3(0.05, 0.0, 0.15), uLongPress * 0.7);
    
    // Specular highlight — ultra glossy
    vec3 lightDir = normalize(vec3(sin(uTime*0.3)*2.0, 2.5, cos(uTime*0.2)*2.0));
    vec3 halfVec = normalize(lightDir + viewDir);
    float spec = pow(max(0.0, dot(normal, halfVec)), 128.0);
    float spec2 = pow(max(0.0, dot(normal, normalize(vec3(-1.5, 1.0, 1.5)))), 64.0) * 0.4;

    // Inner glow
    float innerGlow = pow(1.0 - fresnel, 4.0) * vGlow;
    vec3 glowColor = mix(uColorB, vec3(1.0), 0.5) * innerGlow;

    // Subsurface scatter sim — light bleeds through thin parts
    float sss = pow(max(0.0, dot(-viewDir, normal)), 2.0) * 0.3;
    vec3 sssColor = uColorC * sss;

    // Glitch RGB split
    float glitchLine = step(0.995, fract(sin(uTime * 43.7 + vPosition.y * 100.0) * 9874.3)) * uGlitch;
    vec3 glitchShift = vec3(glitchLine, glitchLine * 0.5, glitchLine * 2.0) * 0.4;

    // Zoom — galaxy inner structures
    float galaxyNoise = fract(sin(dot(vPosition.xy, vec2(12.9898,78.233))) * 43758.5);
    float galaxy = step(0.98, galaxyNoise) * uZoomLevel * 0.8;
    vec3 galaxyColor = vec3(0.8, 0.9, 1.0) * galaxy;

    // Click energy burst
    vec3 clickFlash = vec3(1.0, 0.8, 0.4) * uClickPulse * 0.3;

    // Combine
    vec3 color = baseColor;
    color += vec3(spec + spec2) * 1.5;    // Glossy specular
    color += uColorB * fresnel * 1.2;     // Rim glow
    color += glowColor;
    color += sssColor;
    color += glitchShift;
    color += galaxyColor;
    color += clickFlash;

    // Opacity — translucent core with opaque rim
    float alpha = mix(0.55, 0.92, fresnel) * uOpacity;
    alpha += spec * 0.3;
    alpha = clamp(alpha, 0.0, 1.0);

    // Vignette — entity feels enclosed
    float vig = 1.0 - pow(length(vPosition.xz) * 0.7, 2.0);
    color *= max(0.3, vig);

    gl_FragColor = vec4(color, alpha);
  }
`;
