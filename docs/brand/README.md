# RelKit brand files

The RelKit mark is a cube turned so its front edge splits the width 1 to 1.618,
with the letter R on the larger face and a three-by-three dot grid on the other
two. The brand has two colours and no accent: ink `#171717` and paper `#fafafa`.
Lighter tones are the same ink at lower opacity.

## Files

| File                        | Use                                                             |
| --------------------------- | --------------------------------------------------------------- |
| `relkit-mark.svg`           | The mark. Follows the viewer's light or dark setting.           |
| `relkit-mark-light.svg`     | The mark in ink, for light backgrounds.                         |
| `relkit-mark-dark.svg`      | The mark in paper, for dark backgrounds.                        |
| `relkit-mark-animated.svg`  | The mark building itself, then rippling. CSS only.              |
| `relkit-logo.svg`           | Mark and name. Follows the viewer's light or dark setting.      |
| `relkit-logo-light.svg`     | Mark and name in ink.                                           |
| `relkit-logo-dark.svg`      | Mark and name in paper.                                         |
| `github-avatar.png`         | 512 px square for the `rel-kit` organization avatar.            |
| `github-app-avatar.png`     | 512 px square with room for a circle crop, for the release app. |
| `github-social-preview.png` | 1280 by 640 px for the repository's social preview.             |

The name is Geist semi-bold, converted to outlines, so no file needs a font.

## Where the site uses the mark

- `apps/docs/public/logo.svg` is the one copy the documentation site draws: the
  header, the landing hero, the landing and blog footers and the documentation
  hero all read it. Its lines are a little heavier than the files here because
  it is shown at 20 to 70 pixels. Its `rk-` classes let
  `apps/docs/app/logo-motion.css` animate the hero copy when the landing first
  renders.
- `apps/docs/public/metadata/mark.svg` is the favicon source, heavier again for
  16 pixel tabs. `apps/docs/metadata-templates/README.md` describes that set.

GitHub has no interface for uploading avatars from a script. An owner uploads
the three `github-*.png` files by hand in the organization settings, the release
app settings and the repository settings.
