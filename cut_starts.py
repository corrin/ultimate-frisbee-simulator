"""Supported CMU 2020 entries for the three field cuts."""

STARTS = {
    "U9": ("CMU_143_42", 68),
    "D5": ("CMU_047_01", 34),
    "S797295": ("CMU_127_08", 29),
}

# UFATrack y increases towards the camera, SkillCorner y towards the far side.
FIELD_AXES = {"U9": (1, -1), "D5": (1, -1), "S797295": (1, 1)}
