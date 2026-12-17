import * as T from 'three'
import {Sky} from 'three/addons/objects/Sky.js'
import type {conditions} from './climate'

// Retain Three's Rayleigh/Mie optical model. Replace its cloud layer with
// wind-driven, self-shaded banks and a thin high layer, in linear HDR.
export function atmosphere(scene:T.Scene,renderer:T.WebGLRenderer){
  const dome=new Sky(),mat=dome.material,u=mat.uniforms
  const horizon=(scene.fog as T.Fog).color
  u.horizon={value:horizon}
  u.day={value:1}
  u.amber={value:0}
  u.overcast={value:0}
  mat.fragmentShader='uniform vec3 horizon; uniform float day,amber,overcast;\n'+mat.fragmentShader
    .replace(/\/\/ Clouds[\s\S]*?(?=gl_FragColor)/, `
      float h=max(direction.y,0.);
      float facing=max(cosTheta,0.);
      vec3 dusk=vec3(.023,.055,.14)+vec3(.68,.21,.08)*amber*pow(facing,6.);
      // Compress the forward scattering lobe before adding the direct sun.
      vec3 tint=mix(vec3(.26,.51,.94),vec3(.92,.33,.13),amber);
      vec3 scattered=texColor*.22;
      scattered=scattered/(1.+scattered)*tint;
      float angle=length(direction-vSunDirection);
      float halo=exp(-angle*10.)*.75+exp(-angle*36.)*1.35;
      float disc=1.-smoothstep(.004,.006,angle);
      vec3 beam=mix(vec3(1.,.92,.76),vec3(1.,.53,.18),amber);
      vec3 clearSky=mix(dusk,scattered+beam*(halo+disc*45.),day);
      vec3 grey=mix(vec3(.021,.032,.055),vec3(.36,.44,.55),day);
      vec3 sky=mix(clearSky,grey,overcast);
      // A low optical ceiling prevents cloud noise aliasing at the horizon.
      if(h>.005 && cloudCoverage>.0){
        vec2 plane=direction.xz/(h+.075);
        vec2 wind=vec2(.007,-.0025)*time;
        vec2 p=plane*1.35+wind;
        float detail=fbm(p*4.8+wind*.22);
        p+=.32*vec2(detail,fbm(p*2.7+13.));
        float body=fbm(p)*.78+.22*detail;
        float edge=.71-.46*cloudCoverage;
        float mask=smoothstep(edge-.055,edge+.095,body);
        float shade=fbm(p+vSunDirection.xz*.19);
        float light=clamp(.65+(body-shade)*2.1-(body-edge)*1.6,.12,1.);
        vec3 base=mix(vec3(.21,.29,.43),vec3(.34,.18,.21),amber);
        vec3 top=mix(vec3(1.5,1.48,1.42),vec3(1.5,.68,.35),amber);
        vec3 cloud=mix(base,top,light);
        cloud+=top*pow(facing,16.)*(1.-mask)*2.;
        cloud=mix(cloud,grey*(.46+.76*light),overcast);
        cloud=mix(vec3(.008,.015,.033)+amber*cloud*.13,cloud,day);
        float veil=smoothstep(.53,.78,fbm(plane*vec2(1.2,3.8)+wind*.48));
        sky=mix(sky,cloud,max(mask,veil*.32)*.92*smoothstep(.005,.13,h));
      }
      texColor=mix(vec3(.032,.039,.045)*(.18+day),sky,smoothstep(-.32,0.,direction.y));
      texColor=min(texColor,vec3(55.));
      `)
    .replace('#include <colorspace_fragment>',`
      // Match the distant city fog after filmic tone mapping.
      gl_FragColor.rgb=mix(horizon,gl_FragColor.rgb,smoothstep(.0,.14,abs(direction.y)));
      #include <colorspace_fragment>`)
  dome.scale.setScalar(6000)
  dome.frustumCulled=false
  dome.renderOrder=999
  dome.layers.enable(1)
  scene.add(dome)
  // Share the same diffuse sky and specular probe before, during and after driving.
  scene.environmentIntensity=.38
  let probe:T.WebGLRenderTarget|undefined
  function reflect(){
    const skyScene=new T.Scene()
    skyScene.add(new T.Mesh(dome.geometry,mat))
    const generator=new T.PMREMGenerator(renderer)
    const next=generator.fromScene(skyScene,0,.1,10,{size:128})
    generator.dispose()
    scene.environment=next.texture
    probe?.dispose()
    probe=next
  }
  function set({direction,daylight,cloud,warm,mist,wet}:ReturnType<typeof conditions>){
    const storm=mist?1:T.MathUtils.smoothstep(cloud,.52,.96)
    u.sunPosition.value.copy(direction).multiplyScalar(450000)
    u.turbidity.value=2.2+warm*3+cloud*4
    u.rayleigh.value=2.1+warm*.8
    u.mieCoefficient.value=.004+warm*.003
    u.mieDirectionalG.value=.82
    u.cloudCoverage.value=cloud
    u.day.value=daylight
    u.amber.value=warm
    u.overcast.value=storm
    horizon.set(0xc5dced).lerp(new T.Color(0xffbb87),warm)
      .lerp(new T.Color(wet?0x9baabb:0xbfcbd4),storm)
      .lerp(new T.Color(0x263954),1-daylight)
    renderer.toneMappingExposure=1.02+.1*warm+.14*storm+.42*(1-daylight)
    reflect()
  }
  return {set,update(dt:number,eye:T.Vector3){
    u.time.value+=dt
    dome.position.copy(eye)
  },dispose(){
    scene.environment=null
    probe?.dispose()
    scene.remove(dome)
    dome.geometry.dispose()
    mat.dispose()
  }}
}
