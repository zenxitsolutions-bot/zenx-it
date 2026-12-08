# Activity card photos

Generated using the built-in image-generation tool. The six selected images are stored in
`client/public/images/activities/` as optimized WebP files (maximum 560 by 400 pixels,
quality 68). Full generated originals remain outside the repository. These are illustrative
photos; generic category photos are captioned separately from exact exercise demonstrations.

| File | Use | Bytes |
| --- | --- | ---: |
| back-leg.webp | Supported back leg lift | 17032 |
| movement.webp | Basic movement category | 32284 |
| yoga.webp | Yoga category | 5480 |
| stretching.webp | Stretching category | 4934 |
| breathing.webp | Breathing and stress relief categories | 22022 |
| weights.webp | Weights and gym training categories | 16782 |

Custom activity image URLs take precedence. Existing starter records and assignment snapshots
use these local fallbacks without changing stored prescriptions or adding a data migration.

## Final prompt set

Each final prompt is the following prefix, followed by one scene below, followed by the suffix.

Prefix: Photorealistic editorial wellness activity card photograph, landscape 4:3 composition.

- **back-leg:** An Indian adult woman in modest sage-green athletic clothes performing a SMALL supported back leg lift, full body SIDE PROFILE facing left toward a sturdy chair held with both hands. Standing leg straight but soft, other leg extended just slightly behind her with toe close to ground, torso upright and back neutral, no dramatic extension. Clear visible chair, both legs and both feet. Calm bright cream home studio.
- **movement:** An Indian adult woman in sage-green activewear walking at an easy pace along a flat garden path, full body, comfortable trainers, natural relaxed movement. Bright morning greenery and cream architecture.
- **yoga:** An Indian adult woman in modest sage activewear practicing a calm seated cross-legged easy yoga pose on a mat, upright comfortable posture, full body, softly lit cream studio.
- **stretching:** An Indian adult woman seated upright on a sturdy chair doing a gentle side stretch, one arm overhead, small comfortable movement, both feet planted, full body side three-quarter view. Cream studio.
- **breathing:** An Indian adult woman seated comfortably in a supportive chair with feet planted, one hand resting gently on belly, relaxed breathing and calm expression, full body three-quarter view. Soft cream home studio, sage clothing.
- **weights:** An Indian adult woman in modest sage-green activewear standing in a bright modern gym holding a light dumbbell in each hand by her sides, relaxed neutral standing posture, full body, subtle out-of-focus gym equipment. Clean cream and green palette.

Suffix: Authentic approachable natural photography. Keep the person entirely within the central area with generous space around head and feet so the full body remains legible in a small thumbnail. Professional realistic anatomy, no text, no logos, no graphic overlays, no medical claims, no stylized illustration. This is an exercise category image for a dietitian application, gentle everyday fitness rather than a dramatic sports campaign.
