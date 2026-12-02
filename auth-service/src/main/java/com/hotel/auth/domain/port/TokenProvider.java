package com.hotel.auth.domain.port;

import com.hotel.auth.domain.model.User;

public interface TokenProvider {
    String generate(User user);
}
