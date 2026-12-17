"""Reproject Göteborgs Stad Ortofoto 2021 into the viewer's z14 grid.

Run from the project root with the directory of extracted 1 km GeoTIFFs.
Requires Pillow, pyproj, tifffile and imagecodecs. Source is CC0.
"""
import math
from pathlib import Path
import sys
import tifffile
from PIL import Image
from pyproj import Transformer

source = Path(sys.argv[1])
output = Path('public/aerial')
output.mkdir(parents=True, exist_ok=True)
project = Transformer.from_crs(4326, 3007, always_xy=True)


def corner(i, j):
    lon = i * 360 / 16384 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2*j/16384))))
    return project.transform(lon, lat)


def tile(i, j):
    corners = [corner(i+u, j+v) for u, v in [(0,0), (0,1), (1,1), (1,0)]]
    x, y = zip(*corners)
    left, right = int(min(x)//1000), math.ceil(max(x)/1000)
    bottom, top = int(min(y)//1000), math.ceil(max(y)/1000)
    mosaic = Image.new('RGB', ((right-left)*4000, (top-bottom)*4000))
    for e in range(left, right):
        for n in range(bottom, top):
            path = next(source.rglob(f'{n}_{e}_2021.tif'))
            with tifffile.TiffFile(path) as f:
                page = f.pages[0]
                assert page.shape == (4000,4000,3)
                east,north = page.tags['ModelTiepointTag'].value[3:5]
                assert abs(east-e*1000)<.01 and abs(north-(n+1)*1000)<.01
                mosaic.paste(Image.fromarray(page.asarray()), ((e-left)*4000,(top-n-1)*4000))
    # Over 1.3 km a corner warp stays within one source pixel. Resample
    # at near-native density before low-pass filtering to avoid aliasing.
    quad = [v for a,b in corners for v in ((a-left*1000)*4,(top*1000-b)*4)]
    ortho = mosaic.transform((5240,5240), Image.Transform.QUAD, quad, Image.Resampling.BILINEAR)
    for size in (768,2048):
        image = ortho.resize((size,size),Image.Resampling.LANCZOS)
        image.save(output/f'{i}-{j}-{size}.webp',quality=84,method=3)
    print(i,j,flush=True)


for i in [8736,8735,8737,8734]:
    for j in [4959,4958,4960]:
        tile(i,j)
