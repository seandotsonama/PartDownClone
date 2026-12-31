import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import FreeCAD
import Part
import MeshPart

from assembly import load_assembly, load_motion


def export(src, step, overrides, tessellate=True):
    options = [s for k, v in overrides.items() for s in ('--set', f'{k}={v}')]
    result = subprocess.run(['partup', 'build', str(src), *options, '--json', '--verify', '--force', '-o', str(step)],
                            stdout=subprocess.PIPE, encoding='utf-8')
    if result.returncode:
        sys.exit(result.stdout or f'PartUp failed for {src}')
    report = json.loads(result.stdout)
    if not report['ok'] or not report['valid_step']:
        sys.exit(result.stdout)
    if report['warnings']:
        print(src, report['warnings'])
    shape = Part.read(str(step))
    if not shape.Solids or not shape.isValid():
        sys.exit(f'Invalid or empty STEP for {src}')
    bodies = []
    for solid in shape.Solids if tessellate else []:
        mesh = MeshPart.meshFromShape(Shape=solid, LinearDeflection=0.08,
                                      AngularDeflection=0.14, Relative=False)
        pts, faces = mesh.Topology
        if not faces:
            sys.exit(f'Empty mesh in {src}')
        bodies.append(dict(volume=solid.Volume, center=list(solid.CenterOfMass),
                           xyz=[round(x, 5) for pt in pts for x in pt],
                           indices=[x for tri in faces for x in tri]))
    return dict(bodies=bodies, dimensions=report['dimensions_mm'])


def build():
    scripts = Path(__file__).resolve().parent
    source = Path('Partdown')
    files = sorted([*source.glob('*.part'), *source.glob('*.asm')])
    custom = Path('scene.mjs').is_file()
    assemblies = list(source.glob('*.asm'))
    automatic = not custom and len(assemblies) == 1
    if not files or not custom and not automatic and len(files) != 1:
        sys.exit('Provide one .part, one .asm with its parts, or a custom scene.mjs.')
    if len(set(p.stem.casefold() for p in files)) != len(files):
        sys.exit('Use different stems for parts and assemblies in this starter.')
    if not shutil.which('partup'):
        sys.exit('Put the PartUp command on PATH.')
    esbuild = Path('node_modules/.bin/esbuild' + ('.cmd' if sys.platform == 'win32' else ''))
    if not esbuild.is_file() or not Path('node_modules/three/LICENSE').is_file():
        sys.exit('The project needs local three and esbuild packages.')
    steps = Path('build/STEP')
    steps.mkdir(parents=True, exist_ok=True)
    data = {}
    assembly = motion = None
    timeline = Path('motion.json')
    if automatic:
        assembly, designs = load_assembly(assemblies[0])
        motion = load_motion(assembly, timeline)
    count = len(files)
    for src in files:
        step = steps / (src.stem + '.step')
        data[src.name] = export(src, step, {}, tessellate=not automatic or src.suffix == '.part')
        data[src.name]['source'] = src.read_text(encoding='utf-8')
    if automatic:
        if timeline.exists():
            data[timeline.name] = dict(source=timeline.read_text(encoding='utf-8'))
        for node in assembly['instances']:
            design, name = node['design'], node['file']
            overrides = designs.pop(design, {})
            if not overrides:
                continue
            src = source / name
            info = json.loads(subprocess.check_output(['partup', 'info', str(src), '--json']))
            if any(p['name'] in overrides and overrides[p['name']] != p['value'] for p in info['parameters']):
                step = steps / 'variants' / f'{src.stem}.{design}.step'
                step.parent.mkdir(exist_ok=True)
                data[name].setdefault('variants', {})[design] = export(src, step, overrides)['bodies']
                count += 1
    notices = Path('node_modules/three/LICENSE').read_text(encoding='utf-8')
    if Path('Credits.txt').is_file():
        notices += '\n' + Path('Credits.txt').read_text(encoding='utf-8')
    scene = "import {create} from './scene.mjs'" if custom else "const create=inspectPart"
    if automatic:
        scene = "const create=playAssembly"
    code = scene + '\n' + (scripts / 'viewer.js').read_text(encoding='utf-8')
    result = subprocess.run([str(esbuild.resolve()), '--bundle', '--format=iife', '--minify',
                             '--target=es2022', '--legal-comments=inline'],
                            input=code, encoding='utf-8', capture_output=True)
    if result.returncode:
        sys.exit(result.stderr)
    payload = json.dumps(dict(cad=data, notices=notices, assembly=assembly, motion=motion), separators=(',', ':'), allow_nan=False).encode()
    html = (scripts / 'viewer.html').read_text(encoding='utf-8')
    html = html.replace('__CHECKER__', hashlib.sha256(Path('scripts/physics.mjs').read_bytes()).hexdigest())
    html = html.replace('__DATA__', base64.b64encode(payload).decode())
    html = html.replace('__APP__', result.stdout.replace('</script', r'<\/script'))
    with TemporaryDirectory(dir='build') as folder:
        candidate = Path(folder) / 'Viewer.html'
        candidate.write_text(html, encoding='utf-8')
        subprocess.run(['node', str(scripts / 'record.mjs'), 'check', str(candidate)], check=True)
        candidate.replace('build/Viewer.html')
    print(f'Built {count} verified STEP exports and build/Viewer.html')


if __name__ == '__main__':
    build()
