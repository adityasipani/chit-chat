import axios from "axios";

const USER_KEY = process.env.REACT_APP_LOCALHOST_KEY || "chat-app-current-user";
const TOKEN_KEY = `${USER_KEY}-token`;

export const getToken = () => localStorage.getItem(TOKEN_KEY);

// A saved user without a token is from an older version: treat as logged out.
export const getUser = () =>
  getToken() ? JSON.parse(localStorage.getItem(USER_KEY)) : null;

export const saveUser = (user) =>
  localStorage.setItem(USER_KEY, JSON.stringify(user));

export const saveSession = ({ user, token }) => {
  localStorage.setItem(TOKEN_KEY, token);
  saveUser(user);
};

export const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// Same as axios, but sends the JWT and goes back to login when it is rejected.
export const api = axios.create();

api.interceptors.request.use((config) => {
  config.headers.Authorization = `Bearer ${getToken()}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearSession();
      window.location.assign("/login");
    }
    return Promise.reject(error);
  }
);
