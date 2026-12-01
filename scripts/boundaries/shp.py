"""Minimal reader for Census cartographic-boundary shapefiles (polygon + dBASE)."""
import struct, zipfile


def _dbf(buf):
    n, hlen, rlen = struct.unpack('<I H H', buf[4:12])
    fields, off = [], 32
    while buf[off] != 0x0D:
        name = buf[off:off + 11].split(b'\0')[0].decode('latin-1')
        ftype = chr(buf[off + 11])
        flen = buf[off + 32 - 32 + 16]
        fields.append((name, ftype, flen))
        off += 32
    start = hlen
    rows = []
    for i in range(n):
        rec = buf[start + i * rlen: start + (i + 1) * rlen]
        if not rec or rec[:1] == b'*':
            continue
        p, row = 1, {}
        for name, ftype, flen in fields:
            raw = rec[p:p + flen].decode('latin-1').strip()
            p += flen
            row[name] = raw
        rows.append(row)
    return rows


def _rings(buf, off, content_len):
    """Polygon record -> list of rings (each a list of [x, y])."""
    nparts, npoints = struct.unpack('<II', buf[off + 36:off + 44])
    parts = struct.unpack('<%dI' % nparts, buf[off + 44:off + 44 + 4 * nparts])
    p = off + 44 + 4 * nparts
    pts = struct.unpack('<%dd' % (npoints * 2), buf[p:p + 16 * npoints])
    rings = []
    for i, s in enumerate(parts):
        e = parts[i + 1] if i + 1 < nparts else npoints
        rings.append([[pts[2 * j], pts[2 * j + 1]] for j in range(s, e)])
    return rings


def area(ring):
    a = 0.0
    for i in range(len(ring) - 1):
        a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return a / 2


def read(zip_path, base=None):
    """-> list of (attributes dict, geojson geometry)."""
    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()
        shp_name = next(n for n in names if n.lower().endswith('.shp'))
        dbf_name = shp_name[:-4] + '.dbf'
        shp = z.read(shp_name)
        rows = _dbf(z.read(dbf_name))

    out, off, i = [], 100, 0
    while off < len(shp):
        clen = struct.unpack('>I', shp[off + 4:off + 8])[0] * 2
        body = off + 8
        shape_type = struct.unpack('<I', shp[body:body + 4])[0]
        if shape_type in (5, 15, 25):
            rings = _rings(shp, body, clen)
            # Shapefile holes wind opposite their outer ring and follow it in order.
            polys = []
            for r in rings:
                if area(r) < 0 or not polys:      # outer ring (clockwise => negative here)
                    polys.append([r])
                else:
                    polys[-1].append(r)
            geom = ({'type': 'Polygon', 'coordinates': polys[0]} if len(polys) == 1
                    else {'type': 'MultiPolygon', 'coordinates': polys})
            out.append((rows[i], geom))
        i += 1
        off = body + clen
    return out
