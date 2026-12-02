# -*- encoding: utf-8 -*-

from __future__ import unicode_literals

import pytest

from nebuloch.mods import (
    CannotTranslateMod,
    Variant,
    Translator,
    M,
    qualify_range,
    range_default_value,
)


tr = Translator('Traditional Chinese', '')
rt = Translator('', 'Traditional Chinese')


def test_roundtrip_1():
    v = Variant(
        "While your Passive Skill Tree connects to a class' starting location, you gain:\nMarauder: Melee Skills have %1%%% increased Area of Effect\nDuelist: %2%%% of Attack Damage Leeched as Life\nRanger: %3%%% increased Movement Speed\nShadow: %4$+d%% to Critical Strike Chance\nWitch: %5%%% of maximum Mana Regenerated per second\nTemplar: Damage Penetrates %6%%% Elemental Resistances\nScion: %7$+d to All Attributes",
        ['#'] * 7,
        [],
    )
    assert v.match(v.format([0, 1, 2, 3, 4, 5, 6])) is not None


def test_prev_failed():
    assert (
        tr('每顆暴擊球 +0.3% 暴擊率')
        == '+0.3% to Critical Strike Chance per Power Charge'
    )
    assert tr('增加 15% 地雷傷害') == '15% increased Mine Damage'
    assert (
        tr('0.27% 物理攻擊傷害偷取魔力') == '0.27% of Physical Attack Damage Leeched as Mana'
    )
    assert (
        tr('插槽中寶石被等級 18 的穿透輔助')
        == 'Socketed Gems are Supported by Level 18 Pierce'
    )


def test_per_minute_to_per_second_2dp_if_required():
    assert tr('每秒回復 0.47% 生命') == 'Regenerate 0.47% of Life per second'


def test_d_format():
    v = Variant('{:d}% 機率使敵人逃跑', ['1|#'], [])
    assert v.symbolic == '#% 機率使敵人逃跑'
    assert tr('10% 機率使敵人逃跑') == '10% chance to Cause Monsters to Flee'


def test_explicit_sign():
    v = Variant('每個綠色插槽 +{0}% 全域暴擊加成', ['#'], [])
    assert v.symbolic == '每個綠色插槽 #% 全域暴擊加成'
    assert (
        tr('每個綠色插槽 +10% 全域暴擊加成')
        == '+10% to Global Critical Strike Multiplier per Green Socket'
    )


def test_sign_in_constant():
    v = Variant('玩家每 {0} 等級，插槽中的技能寶石等級 +1', ['1|#'], [])
    assert v.symbolic == '玩家每 # 等級，插槽中的技能寶石等級 #'
    assert M.sub('#', '玩家每 25 等級，插槽中的技能寶石等級 +1') == '玩家每 # 等級，插槽中的技能寶石等級 #'
    assert (
        tr('玩家每 25 等級，插槽中的技能寶石等級 +1')
        == '+1 to Level of Socketed Skill Gems per 25 Player Levels'
    )


def test_s1d():
    v = Variant(
        'Chill Enemy for {0:d} seconds when Hit, reducing their Action Speed by 30%',
        ['#'],
        [],
    )
    assert (
        v.formatter
        == 'Chill Enemy for {0:} seconds when Hit, reducing their Action Speed by 30%'
    )
    assert (
        tr('被擊中時冰緩敵人 1 秒，減少 30% 他們的行動速度')
        == 'Chill Enemy for 1 second when Hit, reducing their Action Speed by 30%'
    )
    assert (
        tr('被擊中時冰緩敵人 2 秒，減少 30% 他們的行動速度')
        == 'Chill Enemy for 2 seconds when Hit, reducing their Action Speed by 30%'
    )


def test_range_looks_like_negative():
    assert (
        rt(
            'Attacks with this Weapon deal 80 to 120 added Chaos Damage against\n'
            'Enemies affected by at least 5 Poisons'
        )
        == '使用此武器攻擊至少有 5 層中毒的敵人，附加 80 至 120 混沌傷害'
    )


def test_not_translated():
    return
    # This was fixed
    assert (
        tr(
            'Adds 154 to 209 Fire Damage to Hits with this Weapon against Blinded Enemies'
        )
        == 'Adds 154 to 209 Fire Damage to Hits with this Weapon against Blinded Enemies'
    )


def test_negative_unsigned():
    # This is a fixed translation bug
    assert tr('30% 更少幻化武器時間') == '30% less Animate Weapon Duration'


def test_divide_by_ten_0dp():
    assert (
        tr('若範圍內含 40 點敏捷，冰霜射擊穿透 5 個額外目標')
        == 'With at least 40 Dexterity in Radius, Ice Shot Pierces 5 additional Targets'
    )


def test_float_literal():
    v = Variant('當你使用弓攻擊時觸發插槽中的 1 個法術，有 0.3 秒冷卻時間', ['100|#'], [])
    assert v.symbolic == '當你使用弓攻擊時觸發插槽中的 # 個法術，有 # 秒冷卻時間'
    assert (
        tr('當你使用弓攻擊時觸發插槽中的 1 個法術，有 0.3 秒冷卻時間')
        == 'Trigger a Socketed Spell when you Attack with a Bow, with a 0.3 second Cooldown'
    )


def test_float_literal2():
    v = Variant('近戰暴擊時觸發 1 個插槽中的冰冷法術，有 0.25 秒冷卻時間', ['#'], [])
    assert v.symbolic == '近戰暴擊時觸發 # 個插槽中的冰冷法術，有 # 秒冷卻時間'
    assert (
        tr('近戰暴擊時觸發 1 個插槽中的冰冷法術，有 0.25 秒冷卻時間')
        == 'Trigger a Socketed Cold Spell on Melee Critical Strike, with a 0.25 second Cooldown'
    )


def test_starts_with_plus():
    assert tr('+79 最大生命') == '+79 to maximum Life'


def test_swap():
    v = Variant('one {1:d} zero {0:d}', ['#', '#'], [])
    assert v.symbolic == 'one # zero #'
    assert v.format([0, 1]) == 'one 1 zero 0'


def test_swap_with_const():
    v = Variant('one {1:d} 999 zero {0:d}', ['#', '#'], [])
    assert v.symbolic == 'one # # zero #'
    assert v.format([0, 1]) == 'one 1 999 zero 0'


def test_default_with_const():
    v = Variant('zero {} 999 one {}', ['#', '#'], [])
    assert v.symbolic == 'zero # # one #'
    assert v.format([0, 1]) == 'zero 0 999 one 1'


def test_negative():
    v = Variant('範圍內每 1 點配置敏捷為 {0} 敏捷', ['#', '#'], [])
    assert v.symbolic == '範圍內每 # 點配置敏捷為 # 敏捷'
    assert (
        tr('範圍內每 1 點配置敏捷為 -1 敏捷')
        == '-1 Dexterity per 1 Dexterity on Allocated Passives in Radius'
    )


def test_indexable_skill_name():
    """Dragonfang's Flight rolls a skill name into the line itself.

    The stat description has `全部 {1} 寶石等級 +{0}`, so the rendered mod
    carries a gem name where the matcher expects a number.
    """
    assert tr('全部 電弧 寶石等級 +3') == '+3 to Level of all Arc Gems'
    assert tr('全部 火球 寶石等級 +2') == '+2 to Level of all Fireball Gems'


def test_indexable_unknown_skill_name():
    with pytest.raises(CannotTranslateMod):
        tr('全部 不是技能 寶石等級 +3')


def test_precision_suffixed_flag():
    """`milliseconds_to_seconds_2dp` scales like `milliseconds_to_seconds`.

    Getting this wrong does not merely misformat the number: the unscaled
    value falls outside the variant's range and the mod stops matching.
    """
    assert (
        tr('格擋時觸發 1 個插槽中的元素法術，冷卻時間為 0.25 秒')
        == 'Trigger a Socketed Elemental Spell on Block, with a 0.25 second Cooldown'
    )


def test_resolve_flag_strips_precision_suffixes():
    from nebuloch.mods import FLAGS, resolve_flag

    assert resolve_flag('milliseconds_to_seconds_2dp') is FLAGS['milliseconds_to_seconds']
    assert resolve_flag('per_minute_to_per_second_2dp_if_required') is FLAGS[
        'per_minute_to_per_second'
    ]
    assert resolve_flag('divide_by_ten_0dp') is FLAGS['divide_by_ten']
    assert resolve_flag('not_a_flag') is None


def test_granted_skill_with_display_link():
    """Unique items grant a skill through a template, not a stat description."""
    assert tr('賦予等級 30 的 [Precision::30|精準]') == 'Grants Level 30 Precision'
    assert tr('賦予等級 22 的 精準') == 'Grants Level 22 Precision'


def test_granted_skill_unknown_name():
    with pytest.raises(CannotTranslateMod):
        tr('賦予等級 30 的 [Nope::30|不是技能]')


def test_impossible_escape():
    """Reworded in 3.29; the notable's name is looked up in the passive data."""
    assert (
        tr('天賦樹中在範圍祭血術內未連結的天賦仍然可以配置\n通途')
        == 'Passive Skills in Radius of Blood Magic can be Allocated\n'
           'without being connected to your tree\nPassage'
    )


def test_impossible_escape_unknown_notable():
    # Used to raise KeyError, which pobgen turns into a 500 rather than a
    # reported translation failure.
    with pytest.raises(CannotTranslateMod):
        tr('天賦樹中在範圍不是天賦內未連結的天賦仍然可以配置\n通途')


def test_indexable_does_not_swallow_trailing_text():
    with pytest.raises(CannotTranslateMod):
        tr('全部 電弧 寶石等級 +3 還有別的')


def test_non_invertible_flag_is_left_unknown():
    """POB renders this as `round(value / 20) * 2`, which is many-to-one.

    Treating it as a plain ratio would translate the mod to a number that is
    quietly wrong; leaving it unknown fails loudly instead.
    """
    from nebuloch.mods import resolve_flag

    assert resolve_flag('divide_by_twenty_then_double_0dp') is None


@pytest.mark.parametrize(
    'mod, english',
    [
        ('10% 法術傷害格擋率', '10% Chance to Block Spell Damage'),
        ('+10% 壓抑法術傷害率', '+10% chance to Suppress Spell Damage'),
    ],
)
def test_no_decimal_artifacts_from_shared_symbolic_keys(mod, english):
    """A legacy variant sharing this key must not corrupt the ordinary mod.

    Scaling by a fraction that does not terminate in decimal used to render
    these as 9.999999999999999999999999999%.
    """
    assert tr(mod) == english


def test_indexable_support_prefers_the_support_gem():
    """The template supplies 輔助, so 分裂 here is Fork Support, not Forked."""
    assert (
        tr('插槽中的寶石被等級 20 的 分裂 輔助')
        == 'Socketed Gems are Supported by Level 20 Fork'
    )
    assert (
        tr('插槽中的寶石被等級 20 的 嗜血 輔助')
        == 'Socketed Gems are Supported by Level 20 Bloodlust'
    )

def test_indexable_support_suffix_in_name_or_template():
    """3.30.0.6 moved 輔助 out of the template and into the spliced name."""
    assert (
        tr('插槽中的寶石被等級 20 的 分裂輔助')
        == 'Socketed Gems are Supported by Level 20 Fork'
    )
    assert (
        tr('插槽中的寶石被等級 20 的 [SupportHypothermia::20|急凍輔助]')
        == 'Socketed Gems are Supported by Level 20 Hypothermia'
    )
    assert (
        tr('插槽中的寶石被等級 20 的 [SupportHypothermia::20|急凍輔助] 輔助')
        == 'Socketed Gems are Supported by Level 20 Hypothermia'
    )


def test_eldritch_pinnacle_presence_prefix():
    """Eldritch implicits fold the presence condition into the API mod text."""
    assert (
        tr('在巔峰頭目面前時，攻擊擊中時獲得 3 層盛怒')
        == 'While a Pinnacle Atlas Boss is in your Presence, Gain 3 Rage on Attack Hit'
    )


def test_eldritch_unique_enemy_presence_prefix():
    """TW labels Unique Enemy as 傳奇頭目; English still says Unique Enemy."""
    assert (
        tr('在傳奇頭目面前時，攻擊擊中時獲得 2 層盛怒')
        == 'While a Unique Enemy is in your Presence, Gain 2 Rage on Attack Hit'
    )


def test_qualify_range_hash_suffixed_bounds():
    assert qualify_range(1, '1|99#')
    assert qualify_range(99, '1|99#')
    assert not qualify_range(100, '1|99#')
    assert qualify_range(100, '100|#')
    assert qualify_range(99, '99#')
    assert not qualify_range(98, '99#')
    assert range_default_value('1|99#') == 1
    assert range_default_value('99#') == 99


def test_variant_accepts_multi_number_flag():
    """3.30 stores flags such as alternate_tree_version_keystone 3 1 4 as a list."""
    v = Variant(
        'Bathed in the blood of {1} sacrificed in the name of {2}',
        ['1', '#', '#', '#'],
        [
            ['alternate_tree_version_name', 1],
            ['alternate_tree_version_keystone', [3, 1, 4]],
        ],
    )
    assert 'alternate_tree_version_name' in v.flags[0]
    assert 'alternate_tree_version_keystone' in v.flags[2]
    assert 'alternate_tree_version_keystone' not in v.flags[0]


def test_unwraps_wiki_link_before_allocates_lookup():
    """3.30 API wraps spliced passive names as [internalId|displayText]."""
    assert tr('配置 [nimbleness412|輕巧]') == 'Allocates Nimbleness'
    assert tr('配置 輕巧') == 'Allocates Nimbleness'


def test_unwraps_wiki_link_on_cluster_added_notable():
    assert (
        tr('1 個附加的天賦為[affliction_notable_martial_momentum|武術氣勢]')
        == '1 Added Passive Skill is Martial Momentum'
    )


def test_stat_template_wiki_link_is_not_unwrapped():
    """Rarity (and similar) templates contain the link in both languages."""
    assert tr('+30%[PlayerItemRarity|物品稀有度]') == '+30% to [PlayerItemRarity|Item Rarity]'


def test_already_english_mod_is_passed_through():
    """TW sometimes returns an already-English line; keep it if it is a real template."""
    assert (
        tr('12% increased Attack Damage while Dual Wielding')
        == '12% increased Attack Damage while Dual Wielding'
    )
    assert (
        tr('附加的小型天賦給予：12% increased Attack Damage while Dual Wielding')
        == 'Added Small Passive Skills grant: 12% increased Attack Damage while Dual Wielding'
    )


def test_unknown_mod_still_fails():
    with pytest.raises(CannotTranslateMod):
        tr('這不是一個詞綴')
    with pytest.raises(CannotTranslateMod):
        tr('this is not a real english stat line')
