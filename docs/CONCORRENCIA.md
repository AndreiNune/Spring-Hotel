# Concorrência e transações

Como o sistema evita overbooking, reserva duplicada e acompanhante além da capacidade — e por que ele **não** usa transações do MongoDB.

## 1. Resposta curta

| Pergunta | Resposta |
|---|---|
| Existe transação (`@Transactional` / multi-documento)? | **Não.** Nenhum `@Transactional`, nenhum `MongoTransactionManager`. |
| Existe controle de concorrência? | **Sim**, com lock otimista (`@Version`) + retry, em dois pontos críticos. |
| Precisa de transação? | Para o desenho atual, não: cada serviço é dono do próprio dado e cada escrita é **atômica por documento**. |
| Onde ficaria frágil se crescesse? | Na publicação do evento depois do `save` (reserva pode ficar `PENDENTE` se o publish falhar) — solução clássica: *outbox pattern*. |

## 2. Por que não usamos transação do MongoDB

Duas razões:

1. **Infraestrutura**: transações no MongoDB exigem **replica set**. O `docker-compose.yml` sobe `mongo:7` como *standalone* (`mongodb://mongo:27017/...`), onde `startTransaction` não existe.
2. **Arquitetura**: o dado é distribuído por serviço — quarto no `roomdb`, reserva no `reservationdb`, usuário no `authdb`. Uma transação ACID não atravessa bancos diferentes; a coordenação correta nesse cenário é **saga com eventos** (é o que o projeto faz), não transação distribuída.

O que o sistema garante sem transação: **nunca dois saves vencem o mesmo documento**. Isso é suficiente porque nenhuma regra de negócio precisa alterar dois documentos ao mesmo tempo.

## 3. Como a concorrência é controlada

### 3.1 Lock otimista na persistência

```java
// reservation-service/.../persistence/ReservationDocument.java
@Version
private Long version;      // mesmo em RoomDocument

// MongoReservationRepository / MongoRoomRepository
try {
    return toDomain(mongo.save(toDocument(room)));
} catch (OptimisticLockingFailureException e) {
    throw new ConcurrencyConflictException("Quarto alterado por outro processo", e);
}
```

O Spring Data compara a versão lida com a do banco. Se outro processo gravou no meio, o `save` falha com `OptimisticLockingFailureException` — a segunda escrita **não sobrescreve** a primeira.

### 3.2 Retry com jitter

```java
// OptimisticRetry.run — 10 tentativas
return action.get();                                   // lê, aplica a regra, salva
catch (ConcurrencyConflictException e) {               // perdeu a disputa
    Thread.sleep(5..25 ms);                            // jitter evita nova colisão
}
```

Cada tentativa **relê** o documento, então a segunda thread já enxerga a reserva da primeira e recusa por sobreposição de datas — sem overbooking.

### 3.3 Onde isso é aplicado

| Serviço | Classe | Regra protegida |
|---|---|---|
| `room-service` | `RoomBookingService` + `OptimisticRetry` | dois pedidos para o mesmo quarto/período: **só um** é aceito |
| `reservation-service` | `ReservationService.mutate` + `OptimisticRetry` | acompanhantes nunca passam da capacidade; cancelar/check-in concorrentes não se sobrescrevem |

`ReservationService.mutate` é o padrão do sistema inteiro:

```java
OptimisticRetry.run(() -> {
    Reservation r = find(id);          // lê
    change.accept(r);                  // aplica a regra (ex.: addGuest)
    return reservations.save(r);       // salva — falha se a versão mudou
});
```

## 4. Idempotência (o outro lado da concorrência)

Mensageria entrega **pelo menos uma vez**: a mesma mensagem pode chegar duas vezes.

- `RoomBookingService` verifica `room.hasBookingOf(reservationId)` antes de reservar: mensagem repetida devolve sucesso **sem duplicar** a reserva.
- O gateway **não** repete `POST`: o filtro `Retry` do Spring Cloud Gateway está configurado só para `GET,HEAD`.
- O frontend também não repete `POST` (retry só em métodos seguros).

## 5. Provas automatizadas

| Teste | Cenário | Asserção |
|---|---|---|
| `ConcurrentBookingTest` (room-service) | 10 threads soltas juntas por `CountDownLatch`, mesmo quarto e período | **exatamente 1** confirmada; 1 booking no documento |
| `ConcurrentGuestsTest` (reservation-service) | 10 threads adicionando acompanhante em quarto de capacidade 2 | **exatamente 2** aceitos; demais recebem `BusinessException` |

Os dois rodam no CI (`mvn verify`) contra um MongoDB real.

## 6. O que aconteceria com transação (e quando valeria a pena)

Se o projeto migrasse para replica set (`--replSet rs0` + `rs.initiate()`) e um `MongoTransactionManager`, daria para envolver, por exemplo, "criar reserva + registrar histórico" em uma única unidade atômica. O custo:

- infraestrutura mais complexa (replica set em vez de `mongod` simples);
- sessões e locks no banco, com impacto em latência;
- risco de retry do driver mascarar conflito de negócio.

Nenhuma dessas necessidades existe hoje: as operações são de **um documento por vez** e a consistência entre serviços é tratada pela saga (confirmação ou recusa com motivo).

## 7. A fragilidade conhecida (e como resolver)

```java
// ReservationService.create
Reservation saved = reservations.save(...);   // 1) grava PENDENTE
events.publish("reservation.requested", ...); // 2) publica o evento
```

Se o passo 2 falhar (broker fora do ar), a reserva fica `PENDENTE` para sempre. É exatamente o problema que o *outbox pattern* resolve: gravar o evento na mesma escrita do documento e publicar depois, com um publicador de retry — mantendo o `PENDENTE` como estado observável e alertável enquanto isso.

**Para a apresentação:** assumir essa limitação vale mais do que escondê-la — mostra que o desenho foi escolhido, não improvisado.
