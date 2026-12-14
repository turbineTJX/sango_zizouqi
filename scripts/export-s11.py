"""Read-only export for 血色衣冠 6.0 SP11 (170010-byte numbered scenarios)."""
import argparse
import csv
import ctypes
import hashlib
import json
import re
import struct
import sys
from functools import lru_cache
from pathlib import Path

# Scenario.s11 supplies the base labels. The SP11 editor uses alternate labels
# and extended skill numbers. Always export the numeric IDs alongside the labels.
SKILLS = {
    8: '仙君', 14: '强渡', 32: '天命', 85: '识鉴', 87: '积蓄', 88: '劝农', 89: '度支', 90: '平准',
    100: '阴阳', 101: '五行', 102: '医术',
    **dict(enumerate(('奇正 摧锋 重甲 节用 求贤 聚养 清野 拱戍 布阵 要击 商才 '
                      '兵圣 兵神 兵仙 战神 战将 巧变 游侠 百战 狙击 神臂 '
                      '治军 坚城 料敌 陷阵 恫吓 破竹 安民 循吏 贤哲 变法 '
                      '法治 后勤 亲和 圣人 运筹 激励 伯乐 清谈').split(), 109)),
    150: '王佐', 151: '步将', 152: '骁将', 153: '和戎',
}
# Inferred from the manual's ordering and bearers, not an embedded string.
INFERRED = {112, 113, 115, 124, 126, 136, 140, 141, 142, 147, 151, 153}
STATES = {0:'君主', 1:'都督', 2:'太守', 3:'一般', 4:'在野', 5:'俘虏',
          6:'未登场', 7:'未发现', 8:'死亡', 9:'特殊', 255:'无身份'}
GRADES = '初熟精极绝宗'
MAGIC = b'KOEI%SAN11'


def require(ok, message):
    if not ok:
        raise ValueError(message)


@lru_cache(maxsize=8192)
def simplify(value):
    if not value or sys.platform != 'win32':
        return value
    value = value.replace('郃','\ue000')
    out = ctypes.create_unicode_buffer(len(value) * 2 + 1)
    if not ctypes.windll.kernel32.LCMapStringW(0x804, 0x02000000, value, -1, out, len(out)):
        raise ctypes.WinError()
    # Windows folds some historical names (e.g. 郃 -> 合) and misses 後.
    return out.value.translate(str.maketrans('\ue000後锺鏐','郃后钟镠'))


def decode(raw):
    # Game-specific Big5 glyphs. Leave other unsupported bytes legible and reversible.
    raw = raw.split(b'\0', 1)[0]
    parts = re.split(rb'(\xfaE|\xfaH|\xfcT)', raw)
    glyphs = {b'\xfaE':'儁', b'\xfaH':'【FA48】', b'\xfcT':'【FC54】'}
    return ''.join(glyphs.get(p) or p.decode('cp950', 'backslashreplace') for p in parts).replace('㏑','傉')


def label(raw):
    return simplify(decode(raw)).strip()


def short(data, at):
    return struct.unpack_from('<h', data, at)[0]


def number(data, at):
    return struct.unpack_from('<I', data, at)[0]


def ref(n):
    return n if n >= 0 else None


def item(rows, n):
    return rows[n] if n is not None and 0 <= n < len(rows) else ''


def common_tables(data):
    require(len(data) == 47928 and data[8:18] == MAGIC, 'Scenario.s11 公共数据版本不匹配')
    places = [label(data[i:i+16]) for i in range(90, 1140, 25)]
    places += [label(data[i:i+16]) for i in range(1140, 2310, 26)]
    skills = {i:label(data[21136+i*93:21142+i*93]) for i in range(100)}
    require(places[7] in ('临淄', '臨淄') and skills[1] == '遁走', '仅支持血色衣冠 6.0 SP11 的地名和特技表')
    return places, {**skills, **SKILLS}


def biographies(data):
    """Optional companion text. Slot 700-702 has separate SCEN003/006 passages."""
    require(data[:4] == b'LS11' and number(data, 290) == 8262, '列传索引不匹配')
    index = [288 + number(data, 290+i*4) for i in range(1000, 1851)]
    result = {}
    for i, (a, b) in enumerate(zip(index, index[1:])):
        require(a+3 <= b <= len(data) and data[b-3:b] == b'\x05'*3, f'列传 {i} 边界不符')
        for part in re.split(rb'\x05{3}', data[a:b-3]):
            tag = re.match(rb'\x05\x05\x04\x02\xe6\x04=(\d)', part)
            key = int(tag[1]) if tag else None
            body = re.sub(rb'\x02\x96\d+x|\xfaI', b'', part[tag.end() if tag else 0:])
            if body.strip():
                result[i, key] = label(body)
    return result


def read_scenario(data, places, skills, bios=None):
    require(len(data) == 170010 and data[8:18] == MAGIC and number(data, 4) == 22,
            '需要 170010 字节的 SCEN 编号剧本，不能使用公共表或存档')
    serial = data[90]
    title = label(data[95:108])
    require(title and 1 <= data[93] <= 12 and 1 <= data[94] <= 31, '剧本名或日期无效')
    people = [data[i:i+152] for i in range(17760,146960,152)]
    surnames = [decode(r[:5])+decode(r[15:19]) for r in people]
    given = [decode(r[5:10])+decode(r[19:23]) for r in people]
    names = [simplify(a+b) for a,b in zip(surnames, given)]
    def person(n):
        return item(names, n) or (f'编号{n}' if n >= 0 else '')
    def skill(n):
        return skills.get(n, '' if n in (-1,255) else f'特技{n}')
    # District IDs, not force IDs, occur on officers and strongholds.
    districts = {}
    for i in range(47):
        a = 156044 + i*8
        if data[a] != 255:
            require(data[a] < 47, f'军团 {i} 势力编号无效')
            districts[i] = (data[a], short(data, a+2))
    forces = {}
    for i in range(47):
        a = 152660+i*72
        lord, advisor, nation = short(data,a), short(data,a+2), data[a+52]
        if lord < 0:
            continue
        require(lord < 850 and -1 <= advisor < 850, f'势力 {i} 人员编号无效')
        k = 162702 + 87*nation
        forces[i] = dict(势力编号=i, 君主=person(lord), 国号=label(data[k:k+6]) if nation<55 else '',
                         军师=person(advisor), 君主编号=lord, 军师编号=ref(advisor), 国号编号=nation,
                         势力色=data[a+53], 科技系=data[a+54])
    def owner(group):
        if group == 255:
            return dict(势力='', 国号='', 军团='', 势力编号=None, 军团编号=None)
        require(group in districts, f'未定义军团 {group}')
        faction, chief = districts[group]
        require(faction in forces, f'军团 {group} 找不到势力 {faction}')
        f = forces[faction]
        return dict(势力=f['君主'], 国号=f['国号'], 军团=person(chief), 势力编号=faction, 军团编号=group)

    sites = []
    for i, name in enumerate(places):
        city = i < 42
        a = 156420+i*81 if city else 159822+(i-42)*64
        pos = a + (5 if city else 1)
        sites.append(dict(地点编号=i, 名称=name, 类别='城市' if city else '关卡' if i<52 else '港口',
                          **owner(data[a]), 士兵=number(data,pos), 钱=number(data,pos+4),
                          粮=number(data,pos+8), 市民=number(data,pos+12),
                          农民=number(data,pos+48), 最大士兵=number(data,a+1) if city else None,
                          **{key:number(data,pos+16+j*4) for j,key in enumerate('枪 戟 弩 马 冲车 井栏 投石 木兽'.split())}))
    officers, relations, stories = [], [], []
    for i, r in enumerate(people):
        base, here, state, spec = short(r,96), short(r,98), r[100], r[124]
        require(state in STATES and max(r[107:113]) < len(GRADES) and r[55] <= 1 and r[129] < 4,
                f'武将 {i} 的身份、性别或适性不匹配')
        require(-1 <= base < len(places) and -1 <= here < len(places), f'武将 {i} 的地点无效')
        group = owner(r[95])
        if state in (0,1,2,3) and base >= 0:
            require(group['势力编号'] == sites[base]['势力编号'], f'武将 {i} 所属与驻地不一致')
        kind = ('特殊势力' if 42 <= r[95] < 47 else '在仕' if state <= 3 else
                '在野' if state in (4,7) else '待登场' if state == 6 else '其他')
        key = dict(编号=i, 姓名=names[i])
        officers.append(dict(**key, 字=label(r[10:15]), 分类=kind, 身份=STATES[state], **group,
                             所属=item(places,base), 所在=item(places,here), 忠诚=r[104], 功绩=struct.unpack_from('<H',r,105)[0],
                             **dict(zip('统率 武力 智力 政治 魅力'.split(),r[113:118])), 五维和=sum(r[113:118]),
                             特技=skill(spec), 特技编号=spec,
                             **{k:GRADES[v] for k,v in zip('枪戟弩骑器水',r[107:113])},
                             性别='男女'[r[55]], 性格=['胆小','冷静','刚胆','莽撞'][r[129]],
                             义理值=r[126], 相性=r[74], 登场年=short(r,56), 出生年=short(r,58), 死亡年=short(r,60),
                             头像编号=short(r,53), 身份码=state, 所属编号=ref(base), 所在编号=ref(here),
                             姓=simplify(surnames[i]), 名=simplify(given[i]), 原名=surnames[i]+given[i],
                             特技名依据='推定' if spec in INFERRED else '仅编号' if spec not in skills and spec!=255 else '无' if spec==255 else '对照表'))
        links = {'父亲':65, '母亲':67, '配偶':70, '义兄弟':72}
        rel = dict(**key, 血缘编号=short(r,63), 世代=r[69])
        for k,at in links.items():
            rel[k] = person(short(r,at))
            rel[k+'编号'] = ref(short(r,at))
        for k,at in [('亲爱',75), ('厌恶',85)]:
            ids = [n for n in struct.unpack_from('<5h',r,at) if n>=0]
            rel[k] = '、'.join(map(person,ids))
            rel[k+'编号'] = ','.join(map(str,ids))
        relations.append(rel)
        bio = (bios or {}).get((i, serial), (bios or {}).get((i,None)))
        # SCEN007 reuses the slot of SCEN006's 戴偃 for 多尔衮 without a new biography.
        if bio and names[i] != '事件' and (i != 703 or names[i] == '戴偃'):
            stories.append(dict(**key, 列传=bio))
    for site in sites:
        assigned = [o for o in officers if o['所属编号']==site['地点编号']]
        site['太守'] = '、'.join(o['姓名'] for o in assigned if o['身份码']==2)
        site['在仕人数'] = sum(o['分类']=='在仕' for o in assigned)
        site['在野人数'] = sum(o['分类']=='在野' for o in assigned)
    for f in forces.values():
        owned = [site['名称'] for site in sites[:42] if site['势力编号']==f['势力编号']]
        f.update(城市数=len(owned), 城市='、'.join(owned),
                 人数=sum(o['势力编号']==f['势力编号'] for o in officers))
    treasures = []
    for i in range(100):
        r = data[146960+i*57:147017+i*57]
        if not r[0]:
            continue
        who, spec = short(r,53), short(r,42)
        treasures.append(dict(编号=i, 名称=label(r[:20]), 持有人=person(who), 埋藏地=item(places,r[55]),
                             特技=skill(spec), 价值=r[51], **dict(zip('统武智政魅',r[44:49])),
                             适性加成='、'.join(k for j,k in enumerate('枪戟弩骑器水') if r[49] & 1<<j),
                             特技编号=ref(spec), 持有人编号=ref(who), 种类编号=r[50], 状态码=r[56]))
    info = dict(剧本号=serial, 剧本=title, 年=short(data,91), 月=data[93], 日=data[94],
                简介=label(data[112:468]), SHA256=hashlib.sha256(data).hexdigest())
    return dict(概要=info, 武将=officers, 势力=list(forces.values()), 据点=sites, 关系=relations, 宝物=treasures, 列传=stories)


def write_csv(path, rows):
    if not rows:
        return
    with path.open('x',encoding='utf-8-sig',newline='') as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        for row in rows:
            writer.writerow({k:("'"+v if isinstance(v,str) and v.lstrip().startswith(('=', '+', '-', '@')) else v)
                             for k,v in row.items()})


def export(source, dest):
    folder = source if source.is_dir() else source.parent
    paths = sorted((p for p in folder.iterdir() if re.fullmatch(r'SCEN\d{3}\.S11', p.name, re.I)),
                   key=lambda p:p.name) if source.is_dir() else [source]
    require(paths, '没有找到 SCEN 加三位数字的剧本文件')
    common = next((p for p in folder.iterdir() if p.name.lower()=='scenario.s11'), None)
    require(common, '请在剧本旁保留 Scenario.s11，以便解析地名和特技')
    places, skills = common_tables(common.read_bytes())
    story_file = folder.parent/'msg'/'S11MSG04.s11'
    bios = {}
    if story_file.is_file():
        try:
            bios = biographies(story_file.read_bytes())
        except (ValueError, struct.error) as error:
            print('跳过可选列传文件', error)
    results = []
    for path in paths:
        try:
            require(path.stat().st_size == 170010, '非支持的 SP11 剧本尺寸')
            result = read_scenario(path.read_bytes(), places, skills, bios)
        except (ValueError, struct.error, IndexError) as error:
            raise ValueError(f'{path.name} 读取失败，{error}') from error
        result['概要']['文件'] = path.name
        results.append(result)
    # Validate every file before creating any output. Never overwrite an earlier export.
    dest.mkdir(parents=True, exist_ok=False)
    (dest/'JSON').mkdir()
    (dest/'CSV').mkdir()
    for result in results:
        meta = result['概要']
        (dest/'JSON'/(Path(meta['文件']).stem+'.json')).write_text(
            json.dumps(result,ensure_ascii=False,indent=2), encoding='utf-8')
        print(meta['文件'],meta['剧本'],len(result['武将']),'条记录',len(result['列传']),'条列传')
    write_csv(dest/'CSV'/'剧本.csv',[r['概要'] for r in results])
    for table in ('武将','势力','据点','关系','宝物','列传'):
        write_csv(dest/'CSV'/(table+'.csv'),[dict(剧本=r['概要']['剧本'],**o,文件=r['概要']['文件'])
                                          for r in results for o in r[table]])
    print(dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='导出血色衣冠 6.0 SP11 剧本资料')
    parser.add_argument('source',type=Path,help='scenario 目录或单个 SCENxxx.S11')
    parser.add_argument('dest',type=Path,help='新建的输出目录')
    args = parser.parse_args()
    export(args.source, args.dest)
