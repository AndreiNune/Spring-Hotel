package com.hotel.auth.spring.persistence;

import com.hotel.auth.domain.exception.BusinessException;
import com.hotel.auth.domain.model.User;
import com.hotel.auth.domain.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/** Adaptador: implementa a porta do dominio usando Spring Data MongoDB. */
@Repository
@RequiredArgsConstructor
public class MongoUserRepository implements UserRepository {

    private final SpringDataUserRepository mongo;

    @Override
    public Optional<User> findById(String id) {
        return mongo.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<User> findByEmail(String email) {
        return mongo.findByEmail(email).map(this::toDomain);
    }

    @Override
    public boolean existsByEmail(String email) {
        return mongo.existsByEmail(email);
    }

    @Override
    public List<User> findAll() {
        return mongo.findAll().stream().map(this::toDomain).toList();
    }

    @Override
    public User save(User user) {
        UserDocument doc = new UserDocument();
        doc.setId(user.getId());
        doc.setName(user.getName());
        doc.setEmail(user.getEmail());
        doc.setPasswordHash(user.getPasswordHash());
        doc.setRole(user.getRole());
        try {
            return toDomain(mongo.save(doc));
        } catch (DuplicateKeyException e) {
            throw new BusinessException("E-mail ja cadastrado");
        }
    }

    private User toDomain(UserDocument d) {
        return new User(d.getId(), d.getName(), d.getEmail(), d.getPasswordHash(), d.getRole());
    }
}
