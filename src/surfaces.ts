import type {RiverUniforms} from './river'
import * as T from 'three'

// Surface codes share one draw call per detail band. Wall coordinates count
// complete bays and floors, so windows always end at a building corner.
export function finish(material:T.MeshLambertMaterial,night={value:0},atmosphere?:RiverUniforms){
  material.onBeforeCompile=shader=>{
    shader.uniforms.citySurface=atmosphere?.citySurface??{value:new T.Vector2()}
    shader.uniforms.cityNight=night
    shader.uniforms.citySun=atmosphere?.riverSun??{value:new T.Vector3(0,1,0)}
    shader.uniforms.cityLight=atmosphere?.riverLight??{value:new T.Vector4(1,0,0,0)}
    shader.vertexShader='attribute vec3 surface; varying vec3 vPattern; varying vec3 vCity;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vPattern=surface; vCity=position;')
    shader.fragmentShader='uniform vec2 citySurface; uniform vec3 citySun; uniform vec4 cityLight; uniform float cityNight; varying vec3 vPattern; varying vec3 vCity;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvCity=vPattern.xy;
      bool retail=vPattern.z>10.;
      float style=vPattern.z-(retail?10.:0.);
      vec2 grid=fract(uvCity);
      vec2 pixel=fwidth(uvCity);
      float detail=1.-smoothstep(.14,.66,max(pixel.x,pixel.y));
      vec3 roomLight=vec3(0.);
      if(style>0.5 && style<3.5){
        bool glass=style>1.5 && style<2.5;
        vec2 opening=glass?vec2(.465,.385):style>2.5?vec2(.43,.235):vec2(.28,.306);
        bool street=retail&&uvCity.y<1.;
        bool door=street&&mod(floor(uvCity.x),5.)==1.;
        if(street)opening=vec2(door?.32:.462,door?.48:.35);
        vec2 q=abs(grid-vec2(.5,street?(door?.38:.47):.5));
        vec2 windowMask=1.-smoothstep(opening-pixel*.5,opening+pixel*.5+.0001,q);
        float pane=windowMask.x*windowMask.y;
        // Seed by plane as well as bay to avoid repeating the same
        // lighting pattern on every street. The normal sign is irrelevant.
        vec3 axis=inverseTransformDirection(normalize(vNormal),viewMatrix);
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
        if(street){
          wall*=.48;
          // Recessed display bays: project the sightline to a back wall
          // behind the glazing so the returns shift as the camera passes.
          vec3 tangent=vec3(axis.z,0.,-axis.x);
          vec2 back=grid-.5-vec2(dot(tangent,eye),eye.y)*.32/max(.2,abs(dot(eye,axis)));
          float insideBay=1.-smoothstep(.41,.48,max(abs(back.x),abs(back.y)));
          float transom=1.-smoothstep(.012,.024+pixel.y,abs(grid.y-.68));
          float frameMask=max(frame,transom);
          clearPane=(1.-frameMask)*(.36+.64*insideBay);
          glazing=mix(vec3(.015,.023,.028),glazing*.46+vec3(.085,.062,.032)*insideBay,clearPane);
          if(door){
            float pull=(1.-smoothstep(.005,.016+pixel.x,abs(q.x-.052)))*step(q.y,.12);
            glazing+=vec3(.43,.39,.33)*pull;
          }
        }
        // A sky reflection sits over room lighting, even on shaded walls.
        vec3 ray=reflect(-eye,axis);
        float glint=max(dot(ray,citySun),0.);
        float warm=cityLight.y;
        vec3 beam=mix(vec3(1.,.92,.78),vec3(1.,.43,.13),warm);
        vec3 sky=mix(vec3(.28,.47,.7),vec3(.54,.62,.7),cityLight.z);
        sky=mix(sky,beam,warm*pow(glint,4.));
        vec3 reflected=sky*smoothstep(-.22,.19,ray.y)*(.105+.32*fresnel);
        reflected+=beam*pow(glint,230.)*2.7*(1.-cityLight.z)*smoothstep(0.,.09,citySun.y);
        vec3 sheen=reflected*cityLight.x*pane*detail*clearPane;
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
        if(randomBay>.57||street){
          vec3 warmth=mix(vec3(.98,.48,.16),vec3(.79,.88,1.),smoothstep(.85,.99,randomBay));
          roomLight=warmth*cityNight*mix(.065,pane*clearPane,detail)*(.32+.8*fract(randomBay*17.));
        }
        roomLight+=sheen;
        if(street)roomLight+=vec3(.48,.29,.12)*detail*clearPane*pane*(.13+.46*cityNight);
        vec3 avg=mix(diffuseColor.rgb,vec3(.155,.225,.29),glass?.7:.33);
        diffuseColor.rgb=mix(avg,mix(wall,glazing,pane),detail);
        diffuseColor.rgb*=.72+.28*smoothstep(0.,6.,vCity.y);
      }else if(style>7.5){
        vec2 vent=vec2(fract(uvCity.x*2.),grid.y)-.5;
        float radius=length(vent);
        float fan=1.-smoothstep(.32,.36+pixel.x,radius);
        diffuseColor.rgb*=1.-fan*(.67+.12*cos(radius*95.)*detail);
      }else if(style>6.5){
        vec2 bars=abs(fract(uvCity*vec2(6.,2.)+.5)-.5);
        diffuseColor.rgb*=1.-.7*(1.-smoothstep(.03,.07+pixel.x,min(bars.x,bars.y)))*detail;
        roomLight+=cityNight*vec3(.16,.11,.06);
      }else if(style>5.5){
        vec2 tiles=uvCity*vec2(4.5,3.2);
        float row=fract(tiles.y);
        float tileDetail=1.-smoothstep(.04,.21,max(pixel.x,pixel.y));
        float rib=cos(tiles.x*6.283);
        diffuseColor.rgb*=1.+tileDetail*(.12*rib-.28*(1.-smoothstep(0.,.19,row)));
      }else if(style>4.5){
        vec2 join=abs(fract(uvCity*vec2(4.,1.)+.5)-.5);
        float seams=1.-smoothstep(.012,.036+pixel.x*4.,join.x);
        float flashing=1.-smoothstep(.003,.012+pixel.y,join.y);
        float fade=1.-smoothstep(.04,.23,max(pixel.x,pixel.y));
        float panelTone=fract(sin(dot(floor(uvCity*vec2(4.,1.)),vec2(13.71,5.23)))*874.);
        diffuseColor.rgb*=1.+((panelTone-.5)*.11-.19*seams-.13*flashing)*fade;
      }
      if(style>4.5){
        float drift=.5+.24*sin(vCity.x*.65+vCity.z*.34)+.18*cos(vCity.z*1.4);
        float accumulation=style>6.5?.36:.74;
        diffuseColor.rgb*=1.-.32*citySurface.x;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.92),citySurface.y*(accumulation+.18*drift));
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
