# Hotel - Microsservicos (Spring Boot + MongoDB + RabbitMQ)

| Servico | Porta | Banco |
|---|---|---|
| gateway-service | 8080 | - |
| auth-service | 8081 | MongoDB `authdb` |
| room-service | 8082 | MongoDB `roomdb` |
| reservation-service | 8083 | MongoDB `reservationdb` |

Pre-requisitos instalados na maquina (sem Docker): **Java 21, Maven, MongoDB (porta 27017), RabbitMQ (5672)**.

## Estrutura de cada servico
```
src/main/java/com/hotel/<servico>/
├── domain/                  <- regras de negocio, Java puro (sem Spring)
│   ├── model/               entidades e enums
│   ├── repository/          interfaces (portas)
│   ├── service/             servicos de dominio (+ OptimisticRetry)
│   ├── event/               eventos trocados pelo RabbitMQ
│   ├── exception/
│   └── port/                (outras portas, ex.: EventPublisher)
└── spring/                  <- tudo que depende de framework
    ├── controller/          REST
    ├── dto/                 request/response
    ├── persistence/         documentos MongoDB + adaptadores dos repositorios
    ├── messaging/           listeners e publisher do RabbitMQ
    ├── config/              beans, RabbitConfig
    └── handler/             tratamento de erros
```

## Como rodar (nesta ordem, um terminal por servico)
    cd auth-service        && mvn spring-boot:run
    cd room-service        && mvn spring-boot:run
    cd reservation-service && mvn spring-boot:run
    cd gateway-service     && mvn spring-boot:run

## Login de administrador
Criado automaticamente na primeira execucao do auth-service (veja `application.yml`):
**admin@hotel.com / admin123**

## Quem pode o que (regras no gateway)
| Acao | HOSPEDE | RECEPCIONISTA | ADMIN |
|---|:-:|:-:|:-:|
| Ver quartos / disponibilidade | x | x | x |
| Criar, editar, remover quartos | | | x |
| Criar reserva, ver as proprias, cancelar a propria | x | x | x |
| Ver todas as reservas, cancelar qualquer uma | | x | x |
| Check-in / check-out | | x | x |
| Colocar / tirar hospedes | | x | x |
| Criar usuarios (admin/recepcionista) | | | x |

## Teste rapido (tudo via gateway)
    # 1. login admin
    curl -s -X POST localhost:8080/auth/login -H 'Content-Type: application/json' \
      -d '{"email":"admin@hotel.com","password":"admin123"}'
    # guarde o token:  TOKEN=...

    # 2. criar quarto (capacidade = maximo de hospedes)
    curl -X POST localhost:8080/rooms -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
      -d '{"number":"101","type":"CASAL","dailyRate":200,"capacity":2}'

    # 3. editar quarto (ex.: aumentar capacidade para 3)
    curl -X PUT localhost:8080/rooms/ID_DO_QUARTO -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
      -d '{"number":"101","type":"CASAL","dailyRate":220,"capacity":3}'

    # 4. tem quartos livres?
    curl "localhost:8080/rooms/availability?checkIn=2026-12-20&checkOut=2026-12-25&type=CASAL" \
      -H "Authorization: Bearer $TOKEN"

    # 5. reservar (fica PENDENTE e vira CONFIRMADA em instantes)
    curl -X POST localhost:8080/reservations -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
      -d '{"roomId":"ID_DO_QUARTO","checkIn":"2026-12-20","checkOut":"2026-12-25"}'

    # 6. colocar / tirar hospedes
    curl -X POST localhost:8080/reservations/ID_RESERVA/guests -H "Authorization: Bearer $TOKEN" \
      -H 'Content-Type: application/json' -d '{"name":"Maria Silva","document":"123.456.789-00"}'
    curl -X DELETE localhost:8080/reservations/ID_RESERVA/guests/ID_HOSPEDE -H "Authorization: Bearer $TOKEN"

    # 7. check-in e check-out (check-in exige ao menos 1 hospede)
    curl -X POST localhost:8080/reservations/ID_RESERVA/check-in  -H "Authorization: Bearer $TOKEN"
    curl -X POST localhost:8080/reservations/ID_RESERVA/check-out -H "Authorization: Bearer $TOKEN"

## Provar o lock otimista (para a apresentacao)
    cd room-service        && mvn test   # 10 threads disputam o mesmo quarto: so 1 confirma
    cd reservation-service && mvn test   # 10 threads adicionam hospedes (capacidade 2): so 2 entram
Para ver o problema: em `RoomDocument` remova `@Version` e rode o teste de novo
(varias reservas serao confirmadas = overbooking).

Os testes precisam do MongoDB no ar. Painel do RabbitMQ: http://localhost:15672 (guest/guest).
