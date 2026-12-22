/** Job type → handler. One job, one file (PLAN §4.1). */
module.exports = {
  send_otp: require('./send_otp'),
  rows_cleanup: require('./rows_cleanup'),
  match_listing: require('./match_listing'),
  match_want: require('./match_want'),
  notify: require('./notify'),
  nearby_digest: require('./nearby_digest'),
  files_cleanup: require('./files_cleanup'),
  offers_expire: require('./offers_expire'),
  deals_remind: require('./deals_remind'),
  chat_images_cleanup: require('./chat_images_cleanup'),
  messages_cleanup: require('./messages_cleanup'),
};
