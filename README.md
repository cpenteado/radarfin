# RadarFin

Controle pessoal de finanças para iPhone: entradas e saídas, contas fixas, lembretes de vencimento e relatório mensal.
É um webapp (PWA): abre no Safari, vai para a tela de início como um app comum e funciona sem internet.

## O que ele faz

- **Início**: saldo do mês, entradas x saídas, saldo previsto e as contas que vencem nos próximos dias (vencidas aparecem em vermelho).
- **Lançamentos**: tudo o que entrou e saiu no mês, agrupado por dia. Toque num item para editar ou excluir.
- **Fixas**: aluguel, luz, salário, IPVA... (mensais ou anuais). Toque em **Pagar** ou **Receber** para registrar o valor real do mês, ou pule um mês.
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

O app precisa estar num endereço **https** para instalar e funcionar offline. Opções gratuitas:

1. **Netlify Drop** (mais rápido): entre em https://app.netlify.com/drop e arraste a pasta `RadarFin`. Você recebe um link https. Entre com uma conta grátis para o site não expirar.
2. **GitHub Pages**: suba a pasta para um repositório e ative *Settings → Pages*.

No iPhone: abra o link no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.

## Atualizar o app

Depois de alterar os arquivos e publicar de novo, aumente a versão em `sw.js` (`radarfin-v1` → `radarfin-v2`).
Feche e abra o app no iPhone para carregar a nova versão. Os dados não são apagados.
