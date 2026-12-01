const followService = require("../services/followService");

// Controllers only translate HTTP <-> service calls; the logic lives in the service.
const wrap = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

module.exports = {
  status: wrap((req) => followService.status(req.user.id, req.params.slug)),
  follow: wrap((req) => followService.follow(req.user.id, req.params.slug)),
  unfollow: wrap((req) => followService.unfollow(req.user.id, req.params.slug)),
  listNotifications: wrap((req) => followService.listNotifications(req.user.id)),
  markAllRead: wrap((req) => followService.markAllRead(req.user.id)),
};
