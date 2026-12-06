const router = require("express").Router();
const {
  requireUser,
  requireCustomerAccount,
} = require("../middleware/auth.middleware");
const { wrap, check, HttpError, object, text } = require("../lib/http");

router.use(requireUser, requireCustomerAccount);

router.get(
  "/profile",
  wrap(async (req, res) => {
    res.json({ status: "success", data: req.customerRecord });
  }),
);

router.patch(
  "/profile",
  wrap(async (req, res) => {
    const body = object(req.body);
    if (
      Object.keys(body).length !== 1 ||
      !Object.hasOwn(body, "address")
    )
      throw new HttpError(
        400,
        "Only the customer profile address can be updated.",
      );
    const address = text(body.address, "Address", 50);
    const profile = check(
      await req.app.locals.db.rpc("hope_update_customer_address", {
        p_actor: req.user.id,
        p_address: address,
      }),
    );
    res.json({
      status: "success",
      data: {
        custno: profile.custno,
        custname: profile.custname,
        address: profile.address,
        payterm: profile.payterm,
      },
    });
  }),
);

module.exports = router;
