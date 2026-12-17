"""Run from project root with the directory holding Göteborg's four DEM zip files.
Requires numpy, tifffile, imagecodecs and pyproj. No GeoTIFFs are written to disk.
"""
import gzip
import io
import sys
import zipfile
from pathlib import Path
import numpy as np
from pyproj import Transformer
import tifffile

# Grid coordinates match the 128 subdivisions of the z14 meshes in terrain.ts.
lat, lon = 57.711015, 11.971882
n = 16384
ox = (lon + 180) * n / 360
oy = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) * n / 2
project = Transformer.from_crs(4326, 3007, always_xy=True)
# 16 x 16 map tiles covering the municipal extracts.
indices = np.arange(2049) / 128
longitude = (8729 + indices) * 360 / n - 180
latitude = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (4951 + indices) / n))))
east, north = project.transform(*np.meshgrid(longitude, latitude))
missing = -32768
grid = np.full(east.shape, missing, dtype='<i2')
for row in (639, 640):
    for col in (14, 15):
        name = f'hojdmodell_2022_{row}_{col}.zip'
        with zipfile.ZipFile(Path(sys.argv[1]) / name) as archive:
            for file in archive.namelist():
                if not file.lower().endswith('.tif'):
                    continue
                y, x = map(int, Path(file).stem.split('_'))
                # Bounding box followed by precise SWEREF grid membership.
                a, b = np.searchsorted(east[0], [x*1000-100, x*1000+1100])
                c, d = np.searchsorted(-north[:,0], [-y*1000-1100, -y*1000+100])
                u = (east[c:d,a:b] - x*1000)*2
                v = ((y+1)*1000 - north[c:d,a:b])*2
                mask = (u>=0)&(u<2000)&(v>=0)&(v<2000)
                data = tifffile.imread(io.BytesIO(archive.read(file)))
                # Median of a 5 x 5 m neighbourhood rejects isolated spikes.
                cols = u[mask].astype(int)[:,None]+np.tile(np.arange(-4,5,2),5)
                rows = v[mask].astype(int)[:,None]+np.repeat(np.arange(-4,5,2),5)
                h = np.median(data[rows.clip(0,1999),cols.clip(0,1999)],axis=1)
                grid[c:d,a:b][mask] = np.where((h>-30)&(h<400),np.rint(h*10),missing)
        print(name, np.sum(grid!=missing), flush=True)
assert np.all(grid[970:1280,790:1090]!=missing), 'Incomplete central district'
print('Origin',grid[round((oy-4951)*128), round((ox-8729)*128)]/10)
Path('public/terrain.bin.gz').write_bytes(gzip.compress(grid.tobytes(), compresslevel=6, mtime=0))
