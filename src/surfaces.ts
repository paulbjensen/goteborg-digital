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
      if(style>0.5 && style<3.5){
        bool glass=style>1.5 && style<2.5;
        vec2 opening=glass?vec2(.465,.385):style>2.5?vec2(.43,.235):vec2(.28,.306);
        vec2 q=abs(grid-.5);
        vec2 windowMask=1.-smoothstep(opening-pixel*.5,opening+pixel*.5+.0001,q);
        float pane=windowMask.x*windowMask.y;
        float randomBay=fract(sin(dot(floor(uvCity),vec2(57.17,31.2)))*1728.);
        float reflection=clamp(normalize(cameraPosition-vCity).y+.45+vCity.y*.008,0.,1.);
        vec3 glazing=mix(vec3(.045,.083,.104),vec3(.29,.443,.555),reflection)*(.68+.42*randomBay);
        if(randomBay>.948)glazing=vec3(.74,.57,.35);
        if(q.x<.017||grid.y>.72)glazing*=.72;
        vec3 wall=diffuseColor.rgb;
        if(grid.y<.065)wall*=.74;
        if(grid.y>.16&&grid.y<.20&&q.x<.335)wall*=1.32;
        vec3 avg=mix(diffuseColor.rgb,vec3(.155,.225,.29),glass?.7:.33);
        diffuseColor.rgb=mix(avg,mix(wall,glazing,pane),detail);
        diffuseColor.rgb*=.72+.28*smoothstep(0.,6.,vCity.y);
      }else if(style>3.5&&style<4.5){
        vec2 p=vCity.xz;
        float waves=sin(p.x*.62+p.y*1.6+sin(p.x*.24)*2.)+sin(p.x*1.3+p.y*3.4);
        diffuseColor.rgb*=1.+.07*waves*(1.-smoothstep(.035,.18,max(pixel.x,pixel.y)));
      }else if(style>4.5){
        diffuseColor.rgb*=1.-.24*(1.-smoothstep(0.,.04+pixel.x,min(grid.x,1.-grid.x)))*detail;
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(style>.5 && style<3.5 && cityNight>0.){
        float lit=fract(sin(dot(floor(uvCity),vec2(57.17,31.2)))*1728.);
        vec2 opening=abs(grid-.5);
        if(lit>.61 && opening.x<.27 && opening.y<.29)
          totalEmissiveRadiance+=vec3(.92,.56,.23)*detail*cityNight;
      }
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
