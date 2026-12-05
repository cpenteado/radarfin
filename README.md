# RadarFin

Controle pessoal de finanças para iPhone: entradas e saídas, contas fixas, lembretes de vencimento e relatório mensal.
É um webapp (PWA): abre no Safari, vai para a tela de início como um app comum e funciona sem internet.

## O que ele faz

- **Início**: saldo do mês, entradas x saídas, saldo previsto e as contas que vencem nos próximos dias (vencidas aparecem em vermelho).
- **Lançamentos**: tudo o que entrou e saiu no mês, agrupado por dia, incluindo as contas fixas ainda não pagas (marcadas como "previsto"), também nos meses futuros. Toque numa conta prevista para mudar o valor ou a data **só naquele mês** ou **daquele mês em diante**. Os meses anteriores nunca mudam.
- **Fixas**: aluguel, luz, salário, IPVA... (todo mês ou todo ano). A conta só existe a partir do primeiro vencimento. Toque em **Pagar** ou **Receber** para registrar o valor real do mês, ou pule um mês.
- **Novo lançamento (+)**: escolha "Não repete", "Todo mês" ou "Todo ano".
- **Categorias** (Ajustes → Editar categorias): renomear atualiza todo o histórico; remover só tira a categoria da lista, sem mexer no que já foi lançado.
- **Relatório**: totais do mês, gastos por categoria, gráfico dos últimos 6 meses e um resumo para compartilhar.
- **Ajustes** (engrenagem): quantos dias antes avisar, categorias, backup/restauração e exportação para planilha (.csv).
- **Lembretes no Calendário do iPhone**: em *Fixas*, o botão "Adicionar lembretes ao Calendário" gera eventos repetidos com alerta antes e no dia do vencimento. Assim o iPhone avisa mesmo com o app fechado.

## Onde ficam os dados

Só no próprio iPhone (armazenamento local do app). Nada vai para servidor nenhum.
Por isso, faça **Ajustes → Fazer backup** de vez em quando e salve o arquivo no iCloud Drive.
Para não perder dados, use sempre o app pelo ícone da tela de início (e não por uma aba do Safari).

## Rodar no computador

```powershell
python -m http.server 8517 --directory D:\Projetos\RadarFin
```

Abra http://localhost:8517

## Colocar no iPhone

O app está publicado no GitHub Pages: **https://cpenteado.github.io/radarfin/**

No iPhone: abra o link no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.

## Atualizar o app

1. Altere os arquivos e aumente a versão em `sw.js` (`radarfin-v1` → `radarfin-v2`).
2. `git commit` e `git push`. O GitHub Pages publica sozinho em cerca de 1 minuto.
3. Feche e abra o app no iPhone (às vezes duas vezes) para carregar a nova versão. Os dados não são apagados.

Os commits deste repositório usam o e-mail privado do GitHub (`...@users.noreply.github.com`), configurado só aqui com `git config user.email`.
