import React from 'react';
import { Bell, CheckCircle, Clock, AlertTriangle, Info, CheckCheck } from 'lucide-react';

export const Notifications = ({ notifications = [], onMarkRead, onMarkAllRead }) => {
  const getIcon = (type) => {
    switch (type) {
      case 'assignment':
        return <Clock className="notif-icon blue" size={18} />;
      case 'resolution':
        return <CheckCircle className="notif-icon green" size={18} />;
      case 'alert':
        return <AlertTriangle className="notif-icon red" size={18} />;
      default:
        return <Info className="notif-icon purple" size={18} />;
    }
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div className="notifications-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ACTIVITY STREAM</span>
          <h1>Campus Notifications & Alerts</h1>
          <p>Real-time updates regarding complaint assignments, status changes, and priority elevations.</p>
        </div>
        {unreadCount > 0 && (
          <button className="secondary-button" onClick={onMarkAllRead}>
            <CheckCheck size={16} /> Mark All as Read
          </button>
        )}
      </div>

      <div className="panel notifications-list-panel">
        {notifications.length === 0 ? (
          <div className="empty-state">
            <Bell size={36} color="#94a3b8" />
            <p>You have no notifications at this time.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <div className={`notification-item ${n.is_read ? 'read' : 'unread'}`} key={n.id}>
              <div className="notif-icon-col">
                {getIcon(n.type)}
              </div>
              <div className="notif-content-col">
                <div className="notif-title-row">
                  <h4>{n.title}</h4>
                  <span className="notif-time">{n.created_at}</span>
                </div>
                <p className="notif-msg">{n.message}</p>
              </div>
              {!n.is_read && (
                <button
                  className="mark-read-btn"
                  onClick={() => onMarkRead && onMarkRead(n.id)}
                  title="Mark as read"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Notifications;

