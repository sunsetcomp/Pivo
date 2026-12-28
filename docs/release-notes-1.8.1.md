# Pivo 1.8.1

## Fixed

- **Less memory kept for the whole session — lean-path shader translations.** The DXIL of the lean-path ("unpromoted fallback") shader translations stayed in memory for the entire run: the after-warmup shed step only looked at the translations attached to the shader record and never at the side table that holds the lean-path ones. They are now shed the same way as every other translation (only when the shader cache can reload the same bytes), so a long session no longer accumulates that DXIL.
- **Less memory kept for the whole session — pipeline map.** The table of title pipelines no longer keeps every pipeline it ever created: a pipeline that was made, released unasked (warmed) and is no longer referenced by any draw, dispatch, waiter or quad-mask variant is swept from the table on every 256th insertion. A pipeline still in use is never touched, and the next creation of an evicted one simply queues it again.
- **Bookkeeping fix:** updated the legacy shader fingerprint used by the pipeline tests for the changed source file.

No interface, setting or gameplay changes — this release is purely about what the runtime keeps in memory over a long session.
