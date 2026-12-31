import json
import math
import re
import subprocess


REFERENCE = '''partdown 2
part "Frame measurement" {
  sketch section on xy { square = rect(1, 1) }
  block = extrude(section, 1)
  frame center = place(origin: [0, 0, 0.5], z: [0, 0, 1], x: [1, 0, 0])
  frame along_x = place(origin: [-1, 0, 0.5], z: [0, 0, 1], x: [1, 0, 0])
  frame along_z = place(origin: [0, 0, -0.5], z: [0, 0, 1], x: [1, 0, 0])
}'''


def integrate(requests):
    lines = ''.join(json.dumps(dict(id=i, op='assembly_integrate', params=params)) + '\n'
                    for i, params in enumerate(requests))
    result = subprocess.run(['partup', 'session'], input=lines, capture_output=True, encoding='utf-8')
    replies = result.stdout.splitlines()
    if result.returncode or len(replies) != len(requests):
        raise SystemExit(result.stderr or 'Assembly playback requires PartUp 0.2.23.')
    for line in replies:
        reply = json.loads(line)
        if not reply['ok'] or not reply['result']['passed']:
            raise SystemExit(line)
        yield {c['id']: c for c in reply['result']['components']}


def arguments(source):
    fields = []
    offset = 0
    depth = 0
    for token in re.finditer(r'"[^"]*"|[][(),]', source):
        char = token.group()
        if char in '([':
            depth += 1
        if char in ')]':
            depth -= 1
        if depth < 0 or (char == ',' and depth == 0):
            fields.append(source[offset:token.start()].strip())
            if depth < 0:
                return fields
            offset = token.end()
    raise SystemExit('Unterminated assembly declaration.')


def measure_frames(folder, declarations, mounts):
    requests = []
    for base, frames in mounts.items():
        lines = ['partdown 2', 'assembly "Mounts" {', declarations]
        if base:
            lines.append(base)
        for index, (target, offset) in enumerate(frames):
            for axis in ('center', 'along_x', 'along_z'):
                name = f'sample_{index}_{axis}'
                lines.append(f'use {name} = part("measurement.part")')
                extra = f', offset_a: {offset}' if offset else ''
                lines.append(f'joint locate_{name} = fixed({target}, {name}.{axis}, same_way: true{extra})')
        requests.append(dict(base_dir=str(folder), source='\n'.join(lines + ['}']),
                             component_sources={'measurement.part': REFERENCE}))

    for frames, points in zip(mounts.values(), integrate(requests), strict=True):
        for index, frame in enumerate(frames.values()):
            for key in ('center', 'along_x', 'along_z'):
                body = points[f'sample_{index}_{key}']
                frame[key] = [(a+b)/2 for a, b in zip(body['bbox_min_mm'], body['bbox_max_mm'])]


def load_assembly(path):
    result = subprocess.run(['partup', 'inspect', str(path), '--contract', '--json'],
                            capture_output=True, encoding='utf-8')
    if result.returncode:
        error = result.stderr + result.stdout
        if '--contract' in error:
            raise SystemExit('This PartUp lacks assembly inspection. Put PartUp 0.2.23 on PATH.')
        raise SystemExit(error)
    contract = json.loads(result.stdout)
    components = {c['id']: c for c in contract['components']}
    params = {p['name']: p['default'] for p in contract['parameters']}
    source = re.sub(r'"[^"]*"|//[^\n]*', lambda m: m[0] if m[0].startswith('"') else '',
                    path.read_text(encoding='utf-8'))

    def scalar(text):
        if text in params:
            return params[text]
        if not re.fullmatch(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\s*(?:deg|mm)?', text):
            raise SystemExit(f'Use a number or assembly parameter for {text!r} in automatic playback.')
        return float(re.sub('deg|mm', '', text))

    options = {}
    poses = {}
    declarations = []
    tokens = re.finditer(r'"[^"]*"|\b(param|let|frame|use|joint|pose|fit|close|check)\s+(?=\w+\s*[:=(])|}', source)
    statements = [m for m in tokens if m[1] or m[0] == '}']
    for start, end in zip(statements, statements[1:]):
        kind = start[1]
        if kind in ('param', 'let', 'frame'):
            declarations.append(source[start.start():end.start()])
            continue
        if kind not in ('use', 'joint', 'pose'):
            continue
        name, body = source[start.end():end.start()].split('=', 1)
        name = name.strip()
        items = arguments(body.split('[' if kind == 'pose' else '(', 1)[1])
        skip = {'use': 1, 'joint': 2, 'pose': 0}[kind]
        values = {k.strip(): v.strip() for k, v in (s.split(':', 1) for s in items[skip:])}
        if kind == 'pose':
            poses[name] = {k: scalar(v) for k, v in values.items()}
        else:
            options[name] = values

    designs = {}
    for name, part in components.items():
        if part['nested'] or 'mirror' in options[name]:
            raise SystemExit(f'{name} needs a custom scene for nested or mirrored geometry.')
        designs[name] = {k: scalar(options[name][k]) for k in part['passed_parameters']}

    joints = {}
    axes = {}

    def add_axis(key, unit, value, position, limit):
        label = position if position in params else key
        axis = dict(unit=unit, value=value, label=label.replace('_', ' '))
        if limit:
            axis['limit'] = [scalar(n.strip()) for n in limit.split('..')]
        axes[key] = axis

    for joint in contract['joints']:
        name, kind = joint['name'], joint['kind']
        opts = options[name]
        if 'follows' in opts or 'pitch' in opts:
            raise SystemExit(f'{name} needs a custom scene for coupled travel.')
        joints[joint['child_component']] = joint
        if kind in ('revolute', 'cylindrical'):
            add_axis(name, 'deg', joint['angle_deg'], opts.get('at'), opts.get('limit'))
        if kind == 'prismatic':
            add_axis(name, 'mm', joint['travel_mm'], opts.get('at'), opts.get('limit'))
        if kind == 'cylindrical':
            add_axis(name + '.z', 'mm', joint['travel_mm'], opts.get('at_z'), opts.get('limit_z'))

    mounts = {}

    def mount(owner, endpoint, offset):
        base = ''
        if owner:
            part = components[owner.partition('[')[0]]
            args = ''.join(f', {k}: {options[part["id"]][k]}' for k in part['passed_parameters'])
            base = f'use subject = part("{part["file"]}"{args})'
            endpoint = 'subject.' + endpoint
        return mounts.setdefault(base, {}).setdefault((endpoint, offset), {})

    placed = next(integrate([dict(path=str(path.resolve()))]))
    instances = []
    for identity, c in placed.items():
        design = identity.partition('[')[0]
        node = dict(id=identity, file=c['file'], design=design)
        joint = joints.get(identity, joints.get(design))
        if joint:
            parent = joint['parent_component']
            target = joint['parent_frame']
            if identity != joint['child_component']:
                target += identity[len(design):]
            opts = options[joint['name']]
            node.update(parent=parent, joint=joint['name'], kind=joint['kind'], sameWay=joint['same_way'],
                        parentFrame=mount(parent, target, opts.get('offset_a')),
                        childFrame=mount(identity, joint['child_frame'], opts.get('offset_b')))
        instances.append(node)

    measure_frames(path.resolve().parent, '\n'.join(declarations), mounts)
    checked = any(c['kind'] == 'no_collisions' and not c['components'] for c in contract['checks'])
    return dict(title=contract['name'], instances=instances, axes=axes, poses=poses, checked=checked), designs


def load_motion(assembly, path):
    if path.exists():
        motion = json.loads(path.read_text(encoding='utf-8'))
    else:
        poses = list(assembly['poses'])
        if not poses:
            assembly['poses']['default'] = {}
            poses = ['default']
        motion = dict(timeline=[[i*2, name, name] for i, name in enumerate(poses)] + [[len(poses)*2, poses[0]]],
                      physics=dict(hz=120, maxTravel=1.5, tolerance=0, contacts=[]))
    timeline = motion.get('timeline') if isinstance(motion, dict) else None
    if not isinstance(timeline, list) or len(timeline) < 2:
        raise SystemExit('The motion timeline must start at zero and have an end time.')
    for i, entry in enumerate(timeline):
        if not isinstance(entry, list) or len(entry) not in (2, 3) or not all(isinstance(x, str) for x in entry[1:]):
            raise SystemExit('Each motion entry needs [seconds, pose] and an optional stage label.')
        time, name = entry[:2]
        if type(time) not in (int, float) or not math.isfinite(time) or (time <= timeline[i-1][0] if i else time != 0):
            raise SystemExit('Use increasing times in seconds starting at zero for the motion timeline.')
        if name not in assembly['poses']:
            raise SystemExit(f'Unknown pose {name!r} in the motion timeline.')
    return motion
