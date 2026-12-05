/* =====================================================================================
   DeliGo team helpers  (Milestone 3 "If a page needs something more, add your own helper")
   Run after the Milestone 2 script and seed_data.sql.
   Every object here is READ-ONLY: views and functions that select data.
   No Milestone 2 table, procedure, function or view is changed, and no business logic is
   re-implemented: all writes on the website go through the Milestone 2 procedures.
   Safe to re-run (each object is dropped first if it exists).
   ===================================================================================== */
SET NOCOUNT ON;
GO

/* ---------- t_CityBusinesses: one row per business that has a building in the 3D city.
   Rejected businesses are left out. Gives what the city needs to style each building:
   type, cuisine, category, zone, status, hours, open-now, rating and menu size. ---------- */
IF OBJECT_ID('dbo.t_CityBusinesses', 'V') IS NOT NULL DROP VIEW dbo.t_CityBusinesses;
GO
CREATE VIEW dbo.t_CityBusinesses
AS
SELECT b.business_id,
       b.name AS business_name,
       b.description,
       b.link_website,
       CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant'
            WHEN ph.business_id IS NOT NULL THEN 'Pharmacy' END AS business_type,
       r.cuisine_type,
       r.food_category,
       ph.pharmacy_type,
       b.zone_id,
       z.zone_name,
       z.delivery_fee,
       b.status,
       b.opening_hour,
       b.closing_hour,
       dbo.h_IsBusinessOpen(b.opening_hour, b.closing_hour, CAST(GETDATE() AS TIME)) AS is_open_now,
       b.expected_delivery_time,
       rs.avg_rating,
       rs.ratings_count,
       (SELECT COUNT(*) FROM Product p WHERE p.business_id = b.business_id AND p.is_available = 1) AS available_products
FROM Business b
JOIN Zone z ON z.zone_id = b.zone_id
LEFT JOIN Restaurant r ON r.business_id = b.business_id
LEFT JOIN Pharmacy ph ON ph.business_id = b.business_id
LEFT JOIN BusinessRatingsSummary rs ON rs.business_id = b.business_id
WHERE b.status IN ('Active', 'Pending', 'Suspended');
GO

/* ---------- t_BusinessReviews: the written feedback of a business, newest first.
   Shows the reviewer as first name + last initial only. ---------- */
IF OBJECT_ID('dbo.t_BusinessReviews', 'IF') IS NOT NULL DROP FUNCTION dbo.t_BusinessReviews;
GO
CREATE FUNCTION dbo.t_BusinessReviews (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT TOP 50
           f.feedback_id,
           f.headline,
           f.description,
           f.rating,
           f.feedback_date,
           u.first_name + ' ' + LEFT(u.last_name, 1) + '.' AS reviewer
    FROM Feedback f
    JOIN SubOrder s ON s.suborder_id = f.suborder_id
    JOIN Orders o ON o.order_id = s.order_id
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN Users u ON u.user_id = c.customer_id
    WHERE s.business_id = @business_id
    ORDER BY f.feedback_date DESC, f.feedback_id DESC
);
GO

/* ---------- t_BusinessMenu: the full menu of an Active business, including items that are
   currently unavailable (shown as "sold out"; Add_To_Cart still refuses them). ---------- */
IF OBJECT_ID('dbo.t_BusinessMenu', 'IF') IS NOT NULL DROP FUNCTION dbo.t_BusinessMenu;
GO
CREATE FUNCTION dbo.t_BusinessMenu (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id,
           p.name AS product_name,
           p.description,
           p.category,
           p.price,
           p.discount_amount,
           p.price - p.discount_amount AS final_price,
           p.is_available
    FROM Product p
    JOIN Business b ON b.business_id = p.business_id
    WHERE p.business_id = @business_id AND b.status = 'Active'
);
GO

/* ---------- t_ProductCategories: categories that can be browsed right now
   (input list for Nearby_Businesses_By_Category). ---------- */
IF OBJECT_ID('dbo.t_ProductCategories', 'V') IS NOT NULL DROP VIEW dbo.t_ProductCategories;
GO
CREATE VIEW dbo.t_ProductCategories
AS
SELECT p.category, COUNT(*) AS product_count
FROM Product p
JOIN Business b ON b.business_id = p.business_id
WHERE p.is_available = 1 AND b.status = 'Active'
GROUP BY p.category;
GO

/* ---------- t_OrderItems: the products of an order (frozen unit prices from checkout). ---------- */
IF OBJECT_ID('dbo.t_OrderItems', 'IF') IS NOT NULL DROP FUNCTION dbo.t_OrderItems;
GO
CREATE FUNCTION dbo.t_OrderItems (@order_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT ci.product_id,
           p.name AS product_name,
           b.business_id,
           b.name AS business_name,
           ci.quantity,
           ci.notes,
           ci.unit_price,
           ci.quantity * ci.unit_price AS line_total
    FROM Orders o
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id
    JOIN Business b ON b.business_id = p.business_id
    WHERE o.order_id = @order_id
);
GO

/* ---------- t_AllOrders: every order with its customer, for the admin order list. ---------- */
IF OBJECT_ID('dbo.t_AllOrders', 'V') IS NOT NULL DROP VIEW dbo.t_AllOrders;
GO
CREATE VIEW dbo.t_AllOrders
AS
SELECT o.order_id,
       o.order_date,
       o.status,
       z.zone_id,
       z.zone_name,
       c.customer_id,
       u.first_name + ' ' + u.last_name AS customer_name,
       (SELECT COUNT(*) FROM SubOrder s WHERE s.order_id = o.order_id) AS number_of_suborders,
       o.discount_amount,
       o.total_amount,
       p.method AS payment_method,
       p.refunded_amount
FROM Orders o
JOIN Cart c ON c.cart_id = o.cart_id
JOIN Users u ON u.user_id = c.customer_id
JOIN Zone z ON z.zone_id = o.zone_id
LEFT JOIN Payment p ON p.order_id = o.order_id;
GO

/* ---------- t_MyFavoriteBusinesses: the businesses a customer marked as favorite
   (My_Favorites lists favorite products only). ---------- */
IF OBJECT_ID('dbo.t_MyFavoriteBusinesses', 'IF') IS NOT NULL DROP FUNCTION dbo.t_MyFavoriteBusinesses;
GO
CREATE FUNCTION dbo.t_MyFavoriteBusinesses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id, b.name AS business_name, z.zone_name, b.status
    FROM Favorite_Business fb
    JOIN Business b ON b.business_id = fb.business_id
    JOIN Zone z ON z.zone_id = b.zone_id
    WHERE fb.customer_id = @customer_id
);
GO

/* ---------- Ownership look-ups. Several Milestone 2 procedures take only a record id
   (Cancel_Order, Mark_Picked_Up, Submit_Feedback, Toggle_Product_Status ...). The website
   uses these to make sure the signed-in user owns the record before it calls them. ---------- */
IF OBJECT_ID('dbo.t_OrderCustomer', 'FN') IS NOT NULL DROP FUNCTION dbo.t_OrderCustomer;
GO
CREATE FUNCTION dbo.t_OrderCustomer (@order_id INT)
RETURNS INT
AS
BEGIN
    RETURN (SELECT c.customer_id FROM Orders o JOIN Cart c ON c.cart_id = o.cart_id WHERE o.order_id = @order_id);
END;
GO

IF OBJECT_ID('dbo.t_SubOrderCustomer', 'FN') IS NOT NULL DROP FUNCTION dbo.t_SubOrderCustomer;
GO
CREATE FUNCTION dbo.t_SubOrderCustomer (@suborder_id INT)
RETURNS INT
AS
BEGIN
    RETURN (SELECT c.customer_id
            FROM SubOrder s JOIN Orders o ON o.order_id = s.order_id JOIN Cart c ON c.cart_id = o.cart_id
            WHERE s.suborder_id = @suborder_id);
END;
GO

IF OBJECT_ID('dbo.t_DeliveryRider', 'FN') IS NOT NULL DROP FUNCTION dbo.t_DeliveryRider;
GO
CREATE FUNCTION dbo.t_DeliveryRider (@delivery_id INT)
RETURNS INT
AS
BEGIN
    RETURN (SELECT rider_id FROM Delivery WHERE delivery_id = @delivery_id);
END;
GO

IF OBJECT_ID('dbo.t_ProductPartner', 'FN') IS NOT NULL DROP FUNCTION dbo.t_ProductPartner;
GO
CREATE FUNCTION dbo.t_ProductPartner (@product_id INT)
RETURNS INT
AS
BEGIN
    RETURN (SELECT b.partner_id FROM Product p JOIN Business b ON b.business_id = p.business_id
            WHERE p.product_id = @product_id);
END;
GO

IF OBJECT_ID('dbo.t_CartCustomer', 'FN') IS NOT NULL DROP FUNCTION dbo.t_CartCustomer;
GO
CREATE FUNCTION dbo.t_CartCustomer (@cart_id INT)
RETURNS INT
AS
BEGIN
    RETURN (SELECT customer_id FROM Cart WHERE cart_id = @cart_id);
END;
GO

PRINT 'DeliGo team helpers created.';
GO
