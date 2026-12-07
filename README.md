# RadarFin

Controle pessoal de finanças para iPhone: entradas e saídas, contas fixas, lembretes de vencimento e relatório mensal.
É um webapp (PWA): abre no Safari, vai para a tela de início como um app comum e funciona sem internet.

## O que ele faz

- **Início**: saldo do mês e entradas x saídas, que abrem ocultos (`R$ *,**`). Toque no olho para mostrar ou esconder. Abaixo, as contas que vencem nos próximos dias (vencidas aparecem em vermelho). Quando o backup está atrasado, aparece um aviso com o botão **Fazer backup**.
- **Lançamentos**: tudo o que entrou e saiu no mês, agrupado por dia e com o ícone da categoria em cada linha, incluindo as contas fixas ainda não pagas (marcadas como "previsto"), também nos meses futuros. Toque numa conta prevista para mudar o valor ou a data **só naquele mês** ou **daquele mês em diante**. Os meses anteriores nunca mudam.
- **Fixas**: aluguel, luz, salário, IPVA... (todo mês ou todo ano). A conta só existe a partir do primeiro vencimento. Toque em **Pagar** ou **Receber** para registrar o valor real do mês, ou pule um mês.
- **Novo lançamento (+)**: abre com o campo Valor já selecionado e o teclado numérico na tela. Escolha "Não repete", "Todo mês" ou "Todo ano".
- **Categoria automática**: ao digitar uma descrição que você já usou (ex.: "iFood"), o app escolhe a categoria da última vez (ex.: Delivery) e avisa logo abaixo. Maiúsculas e acentos não importam. Se você trocar a categoria na mão, ele para de sugerir naquele lançamento. As descrições antigas também aparecem como sugestão enquanto você digita.
- **Categorias** (Ajustes → Editar categorias): toque no ícone ao lado do nome para escolher outro (são 34 opções); renomear atualiza todo o histórico e mantém o ícone; remover só tira a categoria da lista, sem mexer no que já foi lançado.
- **Relatório**: totais do mês, gastos por categoria, gráfico dos últimos 6 meses e um resumo para compartilhar.
- **Ajustes** (engrenagem): quantos dias antes avisar, categorias, data do último backup, backup/restauração e exportação para planilha (.csv).
- **Lembretes no Calendário do iPhone**: em *Fixas*, o botão "Adicionar lembretes ao Calendário" gera eventos repetidos com alerta antes e no dia do vencimento. Assim o iPhone avisa mesmo com o app fechado.

## Onde ficam os dados

Só no próprio iPhone (armazenamento local do app). Nada vai para servidor nenhum.
**Remover o app da tela de início apaga os dados dele**, e nenhum código consegue evitar isso.
Por isso, faça **Ajustes → Fazer backup** de vez em quando: abre o menu de compartilhar do iPhone; escolha **Salvar em Arquivos** e uma pasta do iCloud Drive.
Quando há alterações sem backup há mais de 7 dias (ou nunca houve backup), o Início mostra um aviso com o botão **Fazer backup**. O aviso some depois do backup ou de uma restauração.
Para restaurar (por exemplo, depois de reinstalar o app ou trocar de iPhone), use **Ajustes → Restaurar backup** e escolha o arquivo no iCloud Drive.
Para não perder dados, use sempre o app pelo ícone da tela de início (e não por uma aba do Safari).

## Rodar no computador

```powershell
python -m http.server 8530 --directory D:\Projetos\RadarFin
```

Abra http://localhost:8530

## Colocar no iPhone

O app está publicado no GitHub Pages: **https://cpenteado.github.io/radarfin/**

No iPhone: abra o link no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.

## Atualizar o app

1. Altere os arquivos e aumente a versão em `sw.js` (ex.: `radarfin-v9` → `radarfin-v10`).
2. `git commit` e `git push`. O GitHub Pages publica sozinho em cerca de 1 minuto.
3. Feche e abra o app no iPhone (às vezes duas vezes) para carregar a nova versão. Os dados não são apagados.

## Ícone do app

O desenho fica em `icons/icon.svg` (quadrado, sem cantos arredondados: o iPhone arredonda sozinho).
Os PNGs `icon-180`, `icon-192` e `icon-512` são gerados a partir dele, por exemplo com o Edge em modo headless (`--screenshot --window-size=N,N` numa página que mostra o SVG no tamanho N).
O iPhone guarda o ícone de quando o app foi adicionado. Para ver um ícone novo é preciso remover o app da tela de início e adicionar de novo pelo Safari, **mas remover o app apaga os dados dele**. Antes, faça **Ajustes → Fazer backup**; depois de adicionar de novo, use **Ajustes → Restaurar backup**.

Os commits deste repositório usam o e-mail privado do GitHub (`...@users.noreply.github.com`), configurado só aqui com `git config user.email`.
