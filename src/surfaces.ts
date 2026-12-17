import * as T from 'three'

// Surface codes share one draw call per detail band. Wall coordinates count
// complete bays and floors, so windows always end at a building corner.
export function finish(material:T.MeshLambertMaterial,night={value:0}){
  material.onBeforeCompile=shader=>{
    shader.uniforms.cityNight=night
    shader.vertexShader='attribute vec3 surface; varying vec3 vPattern; varying vec3 vCity;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vPattern=surface; vCity=position;')
    shader.fragmentShader='uniform float cityNight; varying vec3 vPattern; varying vec3 vCity;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvCity=vPattern.xy;
      float style=vPattern.z;
      vec2 grid=fract(uvCity);
      vec2 pixel=fwidth(uvCity);
      float detail=1.-smoothstep(.14,.66,max(pixel.x,pixel.y));
      vec3 roomLight=vec3(0.);
      if(style>0.5 && style<3.5){
        bool glass=style>1.5 && style<2.5;
        vec2 opening=glass?vec2(.465,.385):style>2.5?vec2(.43,.235):vec2(.28,.306);
        vec2 q=abs(grid-.5);
        vec2 windowMask=1.-smoothstep(opening-pixel*.5,opening+pixel*.5+.0001,q);
        float pane=windowMask.x*windowMask.y;
        // Seed by plane as well as bay to avoid repeating the same
        // lighting pattern on every street. The normal sign is irrelevant.
        vec3 axis=normalize(cross(dFdx(vCity),dFdy(vCity)));
        vec2 face=vec2(floor(abs(dot(axis,vCity))*.125),floor(abs(axis.x)*8.));
        float randomBay=fract(sin(dot(floor(uvCity)+face,vec2(57.17,31.2)))*1728.);
        vec3 eye=normalize(cameraPosition-vCity);
        float fresnel=pow(1.-abs(dot(axis,eye)),3.);
        float reflection=clamp(.24+fresnel*.6+vCity.y*.006+.26*eye.y,0.,1.);
        vec3 glazing=mix(vec3(.021,.043,.063),vec3(.32,.49,.63),reflection)*(.68+.42*randomBay);
        float frame=1.-smoothstep(.012,.022+pixel.x*.5,q.x);
        float shade=smoothstep(.52+.39*randomBay,.56+.39*randomBay,grid.y);
        float reveal=smoothstep(.0,.06+pixel.y,opening.y+.5-grid.y);
        float clearPane=(1.-.84*frame)*(1.-.68*shade)*(.48+.52*reveal);
        glazing=mix(vec3(.036,.054,.062),glazing,clearPane);
        vec3 wall=diffuseColor.rgb;
        float sill=1.-smoothstep(.014,.032+pixel.y,abs(grid.y-(.48-opening.y)));
        wall*=1.+.26*sill*(1.-smoothstep(opening.x,opening.x+.08,q.x));
        wall*=.75+.25*smoothstep(.01,.085+pixel.y,grid.y);
        if(style<1.5){
          vec2 brick=uvCity*vec2(12.,38.);
          brick.x+=.5*mod(floor(brick.y),2.);
          vec2 mortar=abs(fract(brick)-.5);
          float seam=smoothstep(.41,.49,max(mortar.x,mortar.y));
          wall*=1.+(.16*seam-.045)*(1.-smoothstep(.1,.7,pixel.y*38.));
        }
        if(randomBay>.57){
          vec3 warmth=mix(vec3(.98,.48,.16),vec3(.79,.88,1.),smoothstep(.85,.99,randomBay));
          roomLight=warmth*cityNight*mix(.065,pane*clearPane,detail)*(.32+.8*fract(randomBay*17.));
        }
        vec3 avg=mix(diffuseColor.rgb,vec3(.155,.225,.29),glass?.7:.33);
        diffuseColor.rgb=mix(avg,mix(wall,glazing,pane),detail);
        diffuseColor.rgb*=.72+.28*smoothstep(0.,6.,vCity.y);
      }else if(style>4.5){
        diffuseColor.rgb*=1.-.24*(1.-smoothstep(0.,.04+pixel.x,min(grid.x,1.-grid.x)))*detail;
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=roomLight;
    `)
  }
}

export function architecture(x:number,z:number,height:number){
  const n=Math.abs(Math.floor(x*19+z*13))%4
  if(height>38||x< -1350&&z> -400&&z<500&&height>15)
    return {style:2,wall:[0x849eaa,0x8097a0,0x546675,0x9cadb8][n],roof:0x78838a}
  if(z< -735||height<7)
    return {style:3,wall:[0xa8afb2,0xd1cdc3,0x9a7761,0xc3b9ab][n],roof:0xa7acaa}
  return {style:1,wall:[0xbc795e,0xe3c699,0xc49b7c,0xeee0ca][n],roof:[0x875041,0x606a6e,0x75918b,0x926456][n]}
}
