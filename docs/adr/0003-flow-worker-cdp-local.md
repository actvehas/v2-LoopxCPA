# ADR-0003 — Flow via Chrome local (CDP), sem AdsPower/M1

**Status:** Aceito

## Decisão
O Flow Worker conecta num Chrome local com `--remote-debugging-port` (perfil logado na conta Flow do usuário). Remove AdsPower, host `m1`, ssh, scp e rsync.

## Razão
AdsPower/M1 era só um container de perfil logado + porta CDP. O submit r2v já aceita `--cdp`. O reCAPTCHA roda no contexto da página e é preservado. Contrato de fronteira: produz `Cenas/(Cena_NNN).mp4|jpg` — motor trocável sem tocar no pipeline.

## Consequências
- (+) Roda numa máquina só, sem infra remota; empacotável.
- (−) Depende de seletores/endpoints do Flow (fragilidade R2) → isolar + auto-update.
