# TODO

## Clips

- [ ] **Drag clips in from other apps** — dropping text/image/file items from another app onto the clips list is not handled: the page shows no insertion gap and nothing is inserted. The outer `ZStack` has `onDropContent` + `onDropSessionUpdated`, but external drags never reach it successfully. Needs investigation of how external drop sessions interact with the List on iOS 27; native in-app reordering and drag-out to other apps already work and must not regress.
