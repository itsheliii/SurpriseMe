# Occasion templates

One small file per occasion. Each one holds the colors, headline, animation, sound and
suggested reveal for that event. Pages never hard-code colors. They call:

```ts
import { getTemplate } from "../templates";
const t = getTemplate(surprise.eventType);   // t.colors.background, t.headline, t.effect ...
```

## Team to-do (pick one, tell the group)

- [ ] Reveal page `/open/{token}`: use `t.colors` for the whole page, `t.headline` as the title
- [ ] Contribute page `/contribute/{token}`: same colors
- [ ] Effects: build one animation per `effect` name (confetti, hearts, petals, caps, bubbles,
      stars, sunrays, clouds, lanterns, feathers). Put them in `frontend/src/effects/`
- [ ] Sounds: add the `.mp3` files named in each template to `frontend/public/sounds/`
      (short, free sounds only; add a mute button, browsers block autoplay)
- [ ] Create page: show each event with its colors in the event picker
- [ ] Respect "reduce motion": no animation when `prefers-reduced-motion` is on

## Add a new occasion (3 steps)

1. Add its name to `EVENT_TYPES` in `shared/src/constants.ts`
2. Copy any file here, rename it, change the values
3. Register it in `index.ts` (TypeScript will show an error until you do)

Then run `npm run build` and `npm test`.
